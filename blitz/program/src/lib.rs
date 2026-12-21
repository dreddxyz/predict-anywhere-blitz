//! A single-use deck commitment, followed by a scoped MagicBlock VRF callback.
use solana_account_info::AccountInfo;
use solana_cpi::invoke_signed;
use solana_instruction::{AccountMeta, Instruction};
use solana_msg::msg;
use solana_program_entrypoint::entrypoint;
use solana_program_error::{ProgramError, ProgramResult};
use solana_pubkey::{pubkey, Pubkey};

entrypoint!(process_instruction);

#[cfg(test)]
mod tests;

const VRF: Pubkey = pubkey!("Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz");
const QUEUE: Pubkey = pubkey!("Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh");
const SYSTEM: Pubkey = pubkey!("11111111111111111111111111111111");
const SLOT_HASHES: Pubkey = pubkey!("SysvarS1otHashes111111111111111111111111111");
const IDENTITY: &[u8] = b"identity";
const REQUEST: u8 = 0;
const FULFILL: u8 = 1;
const PENDING: u8 = 1;
const COMPLETE: u8 = 2;
const STATE_SIZE: usize = 65;

pub fn process_instruction(
    program: &Pubkey,
    accounts: &[AccountInfo],
    input: &[u8],
) -> ProgramResult {
    let [tag, payload @ ..] = input else {
        return Err(ProgramError::InvalidInstructionData);
    };
    let bytes: &[u8; 32] = payload
        .try_into()
        .map_err(|_| ProgramError::InvalidInstructionData)?;
    match *tag {
        REQUEST => request(program, accounts, bytes),
        FULFILL => fulfill(program, accounts, bytes),
        _ => Err(ProgramError::InvalidInstructionData),
    }
}

fn check_state(program: &Pubkey, state: &AccountInfo) -> ProgramResult {
    if state.owner != program {
        return Err(ProgramError::IncorrectProgramId);
    }
    if !state.is_writable || state.data_len() != STATE_SIZE {
        return Err(ProgramError::InvalidAccountData);
    }
    Ok(())
}

fn request(program: &Pubkey, accounts: &[AccountInfo], digest: &[u8; 32]) -> ProgramResult {
    let [payer, state, identity, queue, system, hashes, vrf] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    if !payer.is_signer || !state.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    check_state(program, state)?;
    if !payer.is_writable || !queue.is_writable || payer.key == state.key {
        return Err(ProgramError::InvalidArgument);
    }
    if vrf.key != &VRF
        || !vrf.executable
        || queue.owner != &VRF
        || queue.key != &QUEUE
        || system.key != &SYSTEM
        || hashes.key != &SLOT_HASHES
    {
        return Err(ProgramError::IncorrectProgramId);
    }
    let (our_signer, bump) = Pubkey::find_program_address(&[IDENTITY], program);
    if identity.key != &our_signer {
        return Err(ProgramError::InvalidSeeds);
    }
    {
        let mut data = state.try_borrow_mut_data()?;
        if data.iter().any(|&b| b != 0) {
            return Err(ProgramError::AccountAlreadyInitialized);
        }
        data[0] = PENDING;
        data[1..33].copy_from_slice(digest);
    }
    let ix = request_ix(program, payer.key, state.key, our_signer, digest);
    // A failed request rolls the entire transaction back, including PENDING.
    invoke_signed(
        &ix,
        &[
            payer.clone(),
            identity.clone(),
            queue.clone(),
            system.clone(),
            hashes.clone(),
            vrf.clone(),
        ],
        &[&[IDENTITY, &[bump]]],
    )?;
    msg!("Mystery Market: VRF draw requested");
    Ok(())
}

fn request_ix(
    program: &Pubkey,
    payer: &Pubkey,
    state: &Pubkey,
    identity: Pubkey,
    digest: &[u8; 32],
) -> Instruction {
    // MagicBlock solana-vrf API: 8-byte RequestRandomnessScoped tag, then
    // Borsh RequestRandomness. Only the draw state is sent to our callback.
    let mut data = Vec::with_capacity(119);
    data.extend_from_slice(&10u64.to_le_bytes());
    data.extend_from_slice(digest);
    data.extend_from_slice(program.as_ref());
    data.extend_from_slice(&1u32.to_le_bytes());
    data.push(FULFILL);
    data.extend_from_slice(&1u32.to_le_bytes());
    data.extend_from_slice(state.as_ref());
    data.extend_from_slice(&[0, 1]); // non-signer, writable
    data.extend_from_slice(&0u32.to_le_bytes()); // no callback arguments
    Instruction {
        program_id: VRF,
        accounts: vec![
            AccountMeta::new(*payer, true),
            AccountMeta::new_readonly(identity, true),
            AccountMeta::new(QUEUE, false),
            AccountMeta::new_readonly(SYSTEM, false),
            AccountMeta::new_readonly(SLOT_HASHES, false),
        ],
        data,
    }
}

fn fulfill(program: &Pubkey, accounts: &[AccountInfo], randomness: &[u8; 32]) -> ProgramResult {
    let [authority, state] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    if !authority.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    // The global legacy identity and other programs' scoped identities cannot fulfill this draw.
    let (expected, _) = Pubkey::find_program_address(&[IDENTITY, program.as_ref()], &VRF);
    if authority.key != &expected {
        return Err(ProgramError::InvalidSeeds);
    }
    check_state(program, state)?;
    let mut data = state.try_borrow_mut_data()?;
    if data[0] != PENDING {
        return Err(ProgramError::InvalidAccountData);
    }
    data[33..].copy_from_slice(randomness);
    data[0] = COMPLETE;
    msg!("Mystery Market: VRF draw complete");
    Ok(())
}

use super::*;

// Host-side tests only. The native solana-cpi stub does not execute an oracle.
const PROGRAM: Pubkey = Pubkey::new_from_array([41; 32]);
const DRAW: Pubkey = Pubkey::new_from_array([42; 32]);
const PAYER: Pubkey = Pubkey::new_from_array([43; 32]);

fn account(
    key: Pubkey,
    owner: Pubkey,
    signer: bool,
    writable: bool,
    len: usize,
) -> AccountInfo<'static> {
    AccountInfo::new(
        Box::leak(Box::new(key)),
        signer,
        writable,
        Box::leak(Box::new(1)),
        vec![0; len].leak(),
        Box::leak(Box::new(owner)),
        key == VRF || key == SYSTEM,
    )
}

fn accounts() -> [AccountInfo<'static>; 7] {
    let identity = Pubkey::find_program_address(&[IDENTITY], &PROGRAM).0;
    [
        account(PAYER, SYSTEM, true, true, 0),
        account(DRAW, PROGRAM, true, true, STATE_SIZE),
        account(identity, SYSTEM, false, false, 0),
        account(QUEUE, VRF, false, true, 0),
        account(SYSTEM, SYSTEM, false, false, 0),
        account(SLOT_HASHES, SYSTEM, false, false, 0),
        account(VRF, SYSTEM, false, false, 0),
    ]
}

fn authority(program: &Pubkey) -> AccountInfo<'static> {
    let key = Pubkey::find_program_address(&[IDENTITY, program.as_ref()], &VRF).0;
    account(key, SYSTEM, true, false, 0)
}

fn ix(tag: u8, value: u8) -> [u8; 33] {
    let mut data = [value; 33];
    data[0] = tag;
    data
}

#[test]
fn scoped_request_wire_format() {
    let signer = Pubkey::find_program_address(&[IDENTITY], &PROGRAM).0;
    let ix = request_ix(&PROGRAM, &PAYER, &DRAW, signer, &[9; 32]);
    assert_eq!(ix.program_id, VRF);
    assert_eq!(
        ix.accounts,
        [
            AccountMeta::new(PAYER, true),
            AccountMeta::new_readonly(signer, true),
            AccountMeta::new(QUEUE, false),
            AccountMeta::new_readonly(SYSTEM, false),
            AccountMeta::new_readonly(SLOT_HASHES, false),
        ]
    );
    assert_eq!(&ix.data[..8], &[10, 0, 0, 0, 0, 0, 0, 0]);
    assert_eq!(&ix.data[8..40], &[9; 32]);
    assert_eq!(&ix.data[40..72], PROGRAM.as_ref());
    assert_eq!(&ix.data[72..81], &[1, 0, 0, 0, 1, 1, 0, 0, 0]);
    assert_eq!(&ix.data[81..113], DRAW.as_ref());
    assert_eq!(&ix.data[113..], &[0, 1, 0, 0, 0, 0]);
}

#[test]
fn one_commitment_one_callback() {
    let a = accounts();
    let mut draw = a[1].clone();
    draw.is_signer = false;
    let callback = [authority(&PROGRAM), draw];
    assert!(process_instruction(&PROGRAM, &callback, &ix(FULFILL, 99)).is_err());
    process_instruction(&PROGRAM, &a, &ix(REQUEST, 9)).unwrap();
    assert_eq!(a[1].data.borrow()[0], PENDING);
    assert!(process_instruction(&PROGRAM, &a, &ix(REQUEST, 8)).is_err());
    process_instruction(&PROGRAM, &callback, &ix(FULFILL, 55)).unwrap();
    assert!(process_instruction(&PROGRAM, &callback, &ix(FULFILL, 11)).is_err());
    assert!(process_instruction(&PROGRAM, &a, &ix(REQUEST, 1)).is_err());
    let data = a[1].data.borrow();
    assert_eq!(data[0], COMPLETE);
    assert_eq!(&data[1..33], &[9; 32]);
    assert_eq!(&data[33..], &[55; 32]);
}

#[test]
fn forged_unsigned_and_cross_program_callbacks_do_not_change_state() {
    let a = accounts();
    process_instruction(&PROGRAM, &a, &ix(REQUEST, 9)).unwrap();
    let mut unsigned = authority(&PROGRAM);
    unsigned.is_signer = false;
    let global = Pubkey::find_program_address(&[IDENTITY], &VRF).0;
    for candidate in [
        unsigned,
        authority(&DRAW),
        account(global, SYSTEM, true, false, 0),
        a[0].clone(),
    ] {
        let callback = [candidate, a[1].clone()];
        assert!(process_instruction(&PROGRAM, &callback, &ix(FULFILL, 55)).is_err());
    }
    let data = a[1].data.borrow();
    assert_eq!(data[0], PENDING);
    assert_eq!(&data[33..], &[0; 32]);
}

#[test]
fn reject_substituted_accounts_and_missing_signers() {
    for i in 0..7 {
        let mut a = accounts();
        match i {
            0 | 1 => a[i].is_signer = false,
            _ => a[i].key = &PAYER,
        }
        assert!(process_instruction(&PROGRAM, &a, &ix(REQUEST, 9)).is_err());
        assert_eq!(&**a[1].data.borrow(), &[0; STATE_SIZE]);
    }
}

#[test]
fn reject_wrong_owner_read_only_malformed_or_dirty_state() {
    for state in [
        account(DRAW, SYSTEM, true, true, 65),
        account(DRAW, PROGRAM, true, false, 65),
        account(DRAW, PROGRAM, true, true, 64),
        account(DRAW, PROGRAM, true, true, 66),
    ] {
        let mut a = accounts();
        a[1] = state;
        assert!(process_instruction(&PROGRAM, &a, &ix(REQUEST, 9)).is_err());
        a[1].data.borrow_mut()[0] = PENDING;
        assert!(process_instruction(
            &PROGRAM,
            &[authority(&PROGRAM), a[1].clone()],
            &ix(FULFILL, 9)
        )
        .is_err());
    }
    let a = accounts();
    a[1].data.borrow_mut()[64] = 1;
    assert!(process_instruction(&PROGRAM, &a, &ix(REQUEST, 9)).is_err());
}

#[test]
fn reject_invalid_payloads_and_truncated_account_lists() {
    let a = accounts();
    for data in [&[][..], &[0; 32], &[1; 34], &[2; 33]] {
        assert_eq!(
            process_instruction(&PROGRAM, &a, data),
            Err(ProgramError::InvalidInstructionData)
        );
    }
    assert!(process_instruction(&PROGRAM, &a[..6], &ix(REQUEST, 0)).is_err());
    assert!(process_instruction(&PROGRAM, &a[..1], &ix(FULFILL, 0)).is_err());
}

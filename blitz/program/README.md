# Mystery Market draw program

The organizer commits to a particular deck before MagicBlock supplies the shuffle seed. One successful request and one successful callback produce a shared draw. Playing a round requires no personal wallet or on-chain action.

## Build and test

Run these commands from this directory. The program is a standalone Cargo workspace. The reference build uses Agave cargo-build-sbf 4.1.0 and platform tools v1.57.

```sh
cargo fmt --check
cargo test --locked
cargo clippy --all-targets --locked -- -D warnings
cargo build-sbf --arch v3 --tools-version v1.57 -- --locked
```

The output is `target/deploy/mystery_market.so` unless a custom target directory is set. Keep all generated keys out of source control. The program uses its runtime ID to derive the request and callback authorities.

The unit tests cover instruction bytes, signer and account checks, malformed state, scoped callbacks and replay rejection. The native CPI stub does not execute MagicBlock. The separate Devnet request and callback are the integration evidence.

## Protocol

1. The client creates a fresh rent-exempt, 65-byte, program-owned account and requests the draw in one transaction. The payload is a zero byte followed by the 32-byte SHA-256 digest of the deck. Both payer and draw account sign. The program accepts only an all-zero state.
2. The program stores the digest, marks the draw pending and calls MagicBlock's regular-priority scoped request instruction. The digest doubles as the caller seed. Only the state account is passed through as a writable callback account. A failed CPI reverts the entire request.
3. MagicBlock supplies a one-byte callback tag of 1 followed by 32 random bytes. The callback requires a signer derived from `["identity", our_program_id]` under the MagicBlock VRF program. Only a pending state can transition to complete. Its digest is preserved.

| Request account in order | Access |
| --- | --- |
| Payer | Writable signer |
| Fresh draw account | Writable signer |
| PDA derived from `["identity"]` under our program | Read-only, signs the CPI only |
| MagicBlock base-layer queue | Writable |
| System program | Read-only |
| Slot hashes sysvar | Read-only |
| MagicBlock VRF program | Read-only |

| State byte range | Value |
| --- | --- |
| 0 | 0 uninitialized, 1 pending, 2 complete |
| 1 through 32 | Deck digest |
| 33 through 64 | Callback randomness after completion |

The draw account is single-use. The program accepts multiple independent draw accounts, so the public draw address matters. The organizer could request another draw and publish a different address. The game has no on-chain restriction to one draw per day, no concealed outcomes, no paid entries and no prize settlement. The browser handles scoring.

## Wire references

The native program encodes one fixed request shape to keep the deployed binary small. Check the [MagicBlock SDK instruction builder](https://github.com/magicblock-labs/ephemeral-rollups-sdk/blob/52a650b3e51ce90a501d54aeaf3b02c1b9dd30f5/rust/vrf-sdk/src/instructions.rs), [Borsh field order](https://github.com/magicblock-labs/ephemeral-rollups-sdk/blob/52a650b3e51ce90a501d54aeaf3b02c1b9dd30f5/rust/vrf-sdk/src/types.rs), [callback construction and signing](https://github.com/magicblock-labs/solana-vrf/blob/cacbdd8213727fbf1747a52bb394a32f5f881e4d/program/src/provide_randomness.rs#L159-L201), and [MagicBlock's guide](https://docs.magicblock.gg/pages/verifiable-randomness-functions-vrfs/how-to-guide/quickstart).

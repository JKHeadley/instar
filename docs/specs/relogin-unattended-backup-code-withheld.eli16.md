# Automatic sign-in repair without a tap, while backup codes stay off-limits

## What this is about

When one of the agent's subscription accounts gets signed out, Instar can repair it by itself. A helper session opens the account's own Chrome profile and signs in with the saved password and authenticator code. On a machine set to repair "unattended", this happens with no tap from the owner.

Some Google accounts also have backup codes saved in the vault. A backup code is a single-use recovery code: once used, it is gone, and losing them all can lock an account. The rule is that no agent ever spends one.

## What was wrong

To keep backup codes safe, an earlier change took the blunt route. Any account with a backup code saved was always held for the owner's tap, even on a machine set to unattended. On the Mac mini this means the owner's own account always asks for a tap before a repair can start. When the owner is away, a tap that cannot be given leaves the account signed out.

## What changes

For an account with a backup code saved, an unattended repair no longer uses the helper session at all. A helper session is a full agent that can read the vault, and telling it "don't touch the backup code" is only a request. Instead, the repair runs on Instar's fixed sign-in driver. This is plain code that walks the sign-in pages from a fixed table, and it is the same driver that already does unattended repairs on machines without a helper.

That driver is handed only the password and the authenticator secret. The one lookup it is given refuses the backup code's vault entry by name. If Google asks for a backup code, the driver stops and hands the repair to a person, and it is never retried on its own.

## Safeguards

- No agent session runs for these repairs, and the only secret lookup handed out refuses the backup entry. That is built into the code path, not a written instruction.
- If the backup entry has the same vault name as another secret, the refusal could not tell them apart, so such an account still waits for a tap.
- Every other condition for unattended repair still applies: the account must be on the opted-in list and have a clean record.
- Repairs the owner approves with a tap work exactly as before.

## What you need to decide

Nothing. Undoing it is a single revert.

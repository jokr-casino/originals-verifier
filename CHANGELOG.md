# Changelog

All notable changes to this project are listed here. Versions follow [Semantic Versioning](https://semver.org/).

## 0.1.1 - 2026-12-01

- Coinflip and Duel now have production test vectors (real rounds with revealed seeds). Their server-code vectors are kept as extra cases.
- No change to the verification code.

## 0.1.0 - 2026-12-01

First public version.

- Verification functions for the 12 JOKR Originals: Crash, Dice, Limbo, Plinko, Wheel, Coinflip, Hilo, Keno, Mines, Roulette, Blackjack, Duel.
- Command line: `node bin/verify.mjs`.
- Static page "Verify a round" in `docs/`.
- Test vectors replayed by `npm test`: revealed production rounds for 10 games. Coinflip, Duel and the Crash cash-out rounding have server-code vectors only (not real rounds); production vectors for Coinflip and Duel will follow.

### Rules covered

| Game | Rules in this version |
| --- | --- |
| Crash | Salt versions v1 to v4. Current: v4, return 99.001 %, cash-out rounding by HMAC draw. |
| Dice, Wheel, Coinflip, Hilo | Return 99.001 % (ratio 99001 / 100000), stochastic rounding. |
| Limbo, Plinko, Keno | Tables and formulas at 99.00 % or slightly above, stochastic rounding. |
| Mines | Rules v3: factor 0.9901, multiplier truncated to 4 decimals, cash-out rounded down. |
| Roulette | 37 pockets, standard odds, 70 % of the total stake refunded on 0, rounded down. |
| Blackjack | Six-deck shoe, dealing order only. |
| Duel | House card per round, commission 0.999 % of the pot. |

# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Write to **support@jokr.casino** with the subject "Security - originals-verifier" and include:

- what you found and where (file, function, game);
- the steps or the values needed to reproduce it;
- what you think the impact is.

We acknowledge reports within 3 working days and tell you what we plan to do. Please give us a reasonable time to fix the problem before you publish it.

## Scope

In scope:

- a round whose published values verify here but whose result differs from what the game displayed, or the reverse;
- a flaw in the derivation itself (bias, predictable draw, a commitment that does not bind);
- anything in this repository that would disclose a secret.

Problems with the website, accounts or payments are outside this repository: report them to the same address, they are handled by the same team.

## What this repository contains

Only verification code, paytables and test vectors. It contains no key, no unrevealed server seed and reads no environment variable. The test vectors taken from production contain revealed seeds only, and no account, bet or player identifier.

## Supported versions

The latest tagged version.

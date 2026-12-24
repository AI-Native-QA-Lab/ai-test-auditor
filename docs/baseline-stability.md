<div align="right"><strong>English</strong> · <a href="./zh/baseline-stability.md">简体中文</a></div>

# Baseline stability review

TASK-028 retains the version 1 matching behavior. A fingerprint migration remains a separate design decision.

## Current behavior

The key is the rule ID, input-root-relative file path, line, classification and severity. The saved baseline rejects duplicate keys. Current findings are checked against a set of saved keys, so two current findings with the same key both count as historical.

| Change                             | Result with the existing key      |
| ---------------------------------- | --------------------------------- |
| No change                          | Historical                        |
| A line inserted before the finding | New                               |
| File moved                         | New                               |
| Two findings with the same key     | Both historical if the key exists |

The [regression examples](../tests/core/baseline-stability.test.ts) exercise these cases. Baseline comparison remains advisory and does not change findings or gate inputs.

## Options

- A test ID and evidence offset distinguish owners and locations, including shared evidence. Both can change after edits or moves, so they do not solve line insertion stability.
- A normalized source fingerprint may survive line insertion. Repeated identical expressions can collide, and normalization can hide meaningful edits.
- A versioned multiset could preserve multiplicity and use an explicit matching policy. Moving files still requires a separate identity or migration map.

Keep version 1 unchanged. Any new fingerprint needs independently reviewed examples, collision and duplicate rules, a migration path and an explicit version selection before implementation.

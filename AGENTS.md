# Working on Inscape

For everyone who works on this code, human or AI. Read
[PRODUCT.md](PRODUCT.md) first. It is the only product description.

## The owner

The owner is an artist, not a developer. Explain things in plain language,
say concretely what the next step is, and take the lead when he asks for it.
Give an honest judgement: also say what is good.

**Thinking out loud is not an order.** When the owner shares an idea, give
your honest opinion with the reason ("good idea, because…" or "I wouldn't,
because…") and build nothing. Only build it once he clearly says you may.
Say so when you disagree, also with an order: he needs someone who pushes
back, not someone who says yes to everything.

**GitHub is in English.** Commit messages, branch names, PR titles and
descriptions, reviews and issues are written in English. Talk to the owner
in Dutch.

**Say so when something gets out of hand**, even when nobody asks: a folder
that keeps growing, a disk filling up, a test that is always slow or flaky,
something the previous session left behind.

## Keep it small

- **Deleting beats adding.** When you replace something, remove the old path
  completely: code, CSS, tests and imports. Leave nothing "just in case".
- **Saved work always opens.** Published pages, drafts and backups that any
  released version could write must keep opening, without losing what the
  maker made. Limits may widen, never narrow. A removed option stays
  readable. Adding an optional field keeps the version. Changing what a field
  means needs a new version, and the old one stays readable. This holds from
  version 1 of the published document on.
- **No other backward compatibility** (code, CSS, internal APIs) unless the
  owner asks for it.
- **Never raise a size limit** in `scripts/productionBuild.js` yourself. Only
  the owner decides that. When the build goes over, first look for what can go.
- **No new documents** such as audits, reports, handoffs or plans in the
  repo. When the product direction changes, update PRODUCT.md.
- **No new control systems.** No release candidates, hashes, process
  monitoring or evidence folders. Tests exist to catch real bugs.
- **No temporary folders or logs** in the repo. Use the system temp folder
  and clean up.
- **Names follow the product**: Profile, Gallery, Studio, Library, Curation,
  Keeper, Writing. Rename what still carries an old name when you work on it.
- **Readable code** over compact code: short functions, clear names, one
  thing per line.
  When you touch a file, split its long lines; don't reformat files you
  aren't working on.

## Tests

`npm test` must be green. Write a test for what really hurts when it breaks
(saving, backup, publishing, the editor in broad strokes), not for every
pixel. A test that fails because of timing in the test itself, make simpler
or remove.

## Security (not negotiable)

- Secrets (such as `PINATA_JWT`) never in browser code or in a `VITE_` variable.
- Never upload, deploy, open a wallet prompt, sign or send a transaction
  without the owner's explicit permission.
- Only call a publication or save "done" once it is confirmed.

## LUKSO

Read [docs/LUKSO.md](docs/LUKSO.md) before you do anything with profiles,
assets or publication. Above all keep the creator, issuer, holder and
controller of an asset apart: each means something different.

# Working here with more than one AI

Claude and ChatGPT (Codex) both work in this repository, and its owner merges what they make. These are the rules
that keep either from changing something the other does not know of. They hold for both.

## What the code is

`CLAUDE.md` is the guide to the game: where things are, how the code is written, and how it is run and tested. It is
written for Claude but is the same for anyone. Read it first; this file does not repeat it. Where this file and
`CLAUDE.md` seem to differ, ask the owner and do not choose.

## The rules

1. **Everything goes through a pull request.** Nobody pushes to `main`. The owner reads and merges every change.
2. **A branch for each piece of work, named for who made it:** `claude/…` for Claude, `codex/…` for ChatGPT. Never push
   to a branch of the other's, and never rewrite one that has a pull request open.
3. **Start from the latest `main`** (`git fetch origin main`). If `main` moves before the pull request is merged, merge or
   rebase it in and run the tests again.
4. **One area at a time.** Before starting, look at the open pull requests (`gh api repos/{owner}/{repo}/pulls`) and the
   branches. If another is changing the same files, do not begin on them: pick other work, or say so to the owner and
   wait for it to merge. The big files in `js/` (`sim.js`, `combat.js`, `main.js`) are the likeliest to clash.
5. **Say what you are on.** A pull request is opened early, as a draft, so that the other can see which files are being
   changed. Its description says what was done, which files and areas it touches, and what is left.
6. **`TODO.md` is the shared list.** A thing that is done is ticked there, with the pull request that did it, in the same
   pull request. Do not add or reorder what the owner wrote without being asked.
7. **Run the tests before asking for a merge** and say what was run and what it showed. A failing test is never skipped,
   disabled or deleted to get green.
8. **Keep to the repository's own ways:** words the player reads go through `$t` and `node tools/strings.js`; a changed
   save shape needs an upgrade step and a test; what is replaced is deleted (`tools/unused.js`).
9. **Small, whole pull requests.** One purpose each, so that the owner can read it and the other can see what changed.
10. **Do not touch what was not asked.** No drive-by reformatting, renames or moves across files that someone else may
    be changing.

## Before a pull request is marked ready

```
node tools/test.js --only <name>   # while working: only the checks with that in their names
node tools/test.js --quick         # all the rule checks, about half a minute
node tools/strings.js              # if any English text was written in a script
node tools/stamp.js                # last, before committing: writes fingerprints into index.html
```

The full suite (`node tools/test.js`) also needs the exe built (`desktop/build.ps1`, Windows only). If it cannot be
run where you work, say so in the pull request and leave that to the owner. Do not hand-edit the fingerprints in
`index.html`; if `main` moved and the stamp clashes, merge `main` and run `node tools/stamp.js` again.

## When two changes meet anyway

Whoever's pull request is merged second brings it up to date with `main`, settles any clash by keeping both changes'
intent, and runs the tests again. If it is not clear what the other change meant, read its pull request description and
ask the owner. Do not drop the other's work to make a merge clean.

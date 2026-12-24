# Working with an AI on your homelab

Version: v2026.12.23-3 · Full history: `dashboard/documents/VERSIONS.txt`

This whole dashboard was built by a homelab owner who is not a programmer, together with an AI assistant.
An AI writes code fast. Your network is real: one wrong rule can cut the internet for the whole house.
This guide is the method that kept the project moving **without breaking anything**. It works with any AI assistant.

---

## 1. Ask for an example first

Before any file is changed, ask the AI to **show** what it will do: a picture of the new card, a sample of the output,
the first lines of a script. You approve or change the plan in one sentence, before any work is done.

![Ask for an example first](screenshots/guide-1-example-first.png)

**Make it say "example" out loud.** An AI may show you what a script *would* look like before it exists.
If that is not clearly labeled, you will try to run a file that is not there. Ask: *"Is this an example, or the real file?"*

## 2. One step at a time, safe checks first

- One change, one test, then the next change. Never ten changes at once.
- **Read-only commands first** (look, list, check), then the commands that change something.
- Ask the AI to **warn you before anything that can cut the network**: firewall rules, gateways, VPN, switch ports.
- Ask the AI to say **where** each command runs: on your desktop, on the NAS, on the firewall, in the browser.

## 3. Complete files, with a version

- Ask for **complete files**, ready to copy, not snippets to paste by hand in the middle of a page.
- Every file starts with a version line (`vYYYY.MM.DD-N`) and the 2 previous ones.
- One `VERSIONS.txt` keeps the whole history: what changed, in which file, and why.
  When something breaks next month, this is where you look first.

## 4. Secrets never go in the chat

API keys, tokens and passwords stay out of the conversation. The AI tells you **where** to put them
(for n8n: Credentials), you type them yourself, and they are stored once, encrypted.

![Secrets never go in the chat](screenshots/guide-2-keys.png)

## 5. Fixed rules decide, the AI only explains

In the morning report, **code** decides OK / WARN / CRIT from checked facts (versions, disk usage, uptime).
The local AI only writes the sentence. It never sees anything it could guess from.
When it invents something, you do not change the verdict: you add **one rule** to its prompt.

![Fixed rules decide, the AI only explains](screenshots/guide-3-rules.png)

## 6. Safety nets: test, install, undo

Three small habits make every change reversible:

- **A snapshot before and after each install** (a local git repository next to the site, never published).
- **Automatic page tests**: every page opened in every style, looking for script errors and missing files.
- **Undo in one command**, back to the previous snapshot.

![Safety nets: test, install, undo](screenshots/guide-4-safety-nets.png)

*The scripts in this picture come from the author's own setup. Their English versions are in the kit:
`tools/site/snapshot.sh` and `tools/site/tests/` (see `tools/site/README_SITE.txt`).
Ask your AI to adapt the two folder paths to your server.*

## 7. Before you publish anything

If you share your dashboard (like this kit), check **every** file and **every** image first:
real IP addresses, your domain, user names, people's names, your city, keys.
Redo screenshots with sample data, blur what is left, and check the images again with OCR so no address can be read.

---

## Lessons learned

Real mistakes from building this kit, so you do not repeat them:

- **"Missing" files that were not missing.** The page test said 7 gallery photos were missing, in all 4 styles.
  The photos were fine: their names had spaces (`%20` in the address) and the test did not decode them. Test the test.
- **"The pull request is waiting" - it was already merged.** The AI answered from memory instead of checking.
  Ask it to verify the real state (GitHub, the server, the file) before it tells you something is done or not done.
- **Running a script that did not exist yet.** The AI showed an example of an install script; it looked real, so it was run.
  Since then, every example carries a clear "EXAMPLE ONLY" label.
- **A guess that was wrong twice.** A high threat level was first blamed on a blocklist, then on a game.
  The real cause was a torrent client. When the AI guesses, ask for the check that would prove it.
- **An install that stopped half-way.** The browser for the tests could not install its system libraries on Linux Mint,
  and the script stopped before the useful part. Scripts should say clearly what failed and continue when it is safe.

---

Written by Claude (Anthropic) for the MY HOMELAB project - December 2026

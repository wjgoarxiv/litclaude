## In the Claude app

- Chat and Duet: agents are ignored, so the main conversation does each plan row itself, in order, with the same rule: failing check first, smallest change, then show the passing output.
- Cowork: this agent loads and runs one assigned plan row inside the shared folder, limited to the files and actions its SCOPE line names.
- Not here: no start-work run state and no guard that refuses calls. The assignment is the only authority, and anything outside it is reported back as BLOCKED.

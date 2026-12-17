## In the Claude app

The humanizer rewrites a draft in the writer's own voice, using its pattern and playbook references. In Claude Code a check runs before each reader-facing write. Here you run that check yourself.

- Chat and Duet: rewrite the pasted draft by the references and give the result in the reply. When the code sandbox can run Node, run `scripts/detect.mjs` on the draft first and fix any block finding. Otherwise apply the same rules by reading and say once that the detector did not run.
- Cowork: with a project folder, run the detector on the file, use the Python extractor for DOCX and PPTX when it is present, and edit the file in place only when the user asked for that.
- Not here: the automatic write-time check and any warning it would print. Skip the motion guide unless the user is working on frontend animation.

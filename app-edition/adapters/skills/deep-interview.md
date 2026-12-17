## In the Claude app

The interview needs only questions and answers, so it runs the same way on every surface. What changes is where its notes are kept.

- Chat and Duet: ask one question per round in the reply, using the question tool when it is offered. Keep the context notes, ambiguity score and round count in the conversation and show the finished spec in the reply. Skip the steps that write `.litclaude/deep-interview/` files and the colour banner script.
- Cowork: with a project folder, write the context, state, transcript and spec files under `.litclaude/deep-interview/` as the skill describes, so an interrupted interview resumes by reading them.
- Not here: Claude Code's automatic hand-off. When the spec is ready, tell the user to say `lit plan` with the spec, or to ask for the build, and wait for the answer.

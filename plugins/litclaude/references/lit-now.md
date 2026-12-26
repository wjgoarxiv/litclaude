# `lit now`: where this session stands and what the user has to do

The user looked away and wants to know, in ten seconds, where this session is and whether anything waits for them.

Read-only: start, write, approve, push, pause and end nothing. The question answers no approval that is still open.
It is no reason to stop either: after the answer, go on with the work that was running, in the same turn.

Take the facts from this conversation, the plan file that is running (its ticked rows), helpers and background
commands still running, and steps waiting for approval. Check what is cheap to check instead of remembering it, with
at most two quick read-only checks. This is about this session only. If it turns out to have done nothing yet, say so in
one line, name `lit now detail` for the other sessions, and skip the parts below.

## The answer: five parts, at most about 25 lines, in the user's language

1. One bold sentence: where it stands.
2. A plain-text block, one line per stage: name, a bar of ten cells, state (done, now, waits for you, not started),
   and `<<<` at the current one. Fill a bar only from something counted, such as ticked rows or passed checks.
   Without a count, write the state and no bar.
3. What is happening now, in one to three short sentences. Trouble comes first, said plainly.
4. **What you do now**: the exact words to type or the one decision, or "nothing, you can wait". At most two choices,
   and say which one you would pick.
5. Time left, only if it was measured or a tool reports it. Otherwise say what it waits for.

Asked only one thing ("내가 뭐하면 돼?", "ETA?"), lead with that part. With a single stage, part 2 may go.

## Examples

**로그인 고치기는 거의 끝났고, 지금 마지막 검사를 돌리고 있어요.**

```
원인 찾기    ██████████  끝
고치기       ██████████  끝
검사         ██████░░░░  지금 (5개 중 3개 통과)  <<<
올리기                   당신을 기다림
```

검사 하나가 처음에 실패해서 고쳤고, 지금은 통과합니다. 남은 두 개가 돌고 있어요.

**지금 할 일:** 없어요, 기다리면 됩니다. 검사가 끝나면 올려도 되는지 물어볼게요.

남은 시간은 재 보지 않았어요. 검사 두 개가 끝나기를 기다리는 중입니다.

---

**The report is written, but it needs a decision from you before I can finish.**

```
Collect the numbers   ██████████  done
Write the report      ██████████  done
Final figures                     waits for you  <<<
Send                              not started
```

The March figures differ between the two files you gave me, so the total would be wrong with one of them.

**What you do now:** type `use the bank file` or `use the spreadsheet`. I would pick the bank file; it is newer.

Nothing is running. It waits for your answer.

## Traps

- A percent or a time nobody measured. No count means no bar, and never guess a time.
- Treating the question as a new task and leaving the running work behind.
- Leaving out part 4. "Nothing, you can wait" is an answer the user needs to read.
- File paths, commit ids, test counts or internal names, unless the user has to type them.
- Calling something done because it was said to be done. Say what was checked and what was not.

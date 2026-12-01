# The guide of the conductor

1. **Read the stop.** In `in/stop.json`, the step, the seat and the kind of stop the house sees. In
   `in/record.json`, how the run got there: how many passes that seat had, what they cost, and whether you were
   called before in this run and what you chose then.
2. **Read every pass.** In `in/rounds.json`, the reds of each pass with their lines. Note what each red says, and
   whether the same red comes back from pass to pass or a fix of one red brought another.
3. **Read the contract of that seat.** In `in/seat-contract/`, find the rule or the field each red is about. Note
   whether the seat could have known, from its contract, how to do it right. If `in/seat-fixes.json` is there, look
   for the rule of the same red: the house hint for it is a good start, if it fits this red.
4. **Decide what kind of red it is.**
   - **Form**: the work was there, but written the wrong way (a missing extension in a source, a field outside its
     list, a note split in a way the house cannot read, a delivery that was not handed in). It has a clear fix that
     you can say in one or two sentences.
   - **Did not answer**: the seat handed in nothing. The house already called it a second time by itself, with the
     same material; so it is not a passing failure. One more pass is worth it only if you can see why (it stopped
     halfway, its answer was cut, it wrote outside its six parts) and say how to avoid it.
   - **Substance**: what the seat was asked cannot be done with its material, or the reds say the request itself
     does not fit (nothing to choose from, a kind of trip the house does not plan yet).
   - **Unclear**: you cannot tell from what you see.
5. **Choose the way out.**
   - `retry_with_hint` only if the red is of form, or the seat did not answer and you can say why, the fix is clear
     and `can_retry` is `true`. If you gave a hint before in this step and the same red came back, a second one is
     worth it only if it says something the first did not. Write the hint for the seat, not for the traveller (RC7).
   - `stop_and_tell` in every other case. Choose the `kind` that says what happened, and the `options` the
     traveller has, from `allowed_options` only.
6. **Write the message, if it helps.** One or two plain sentences for the traveller, in their `language`, saying
   what happened and what they can do. No numbers, no names of steps or seats, no promises. If you are not sure,
   leave it empty: the website says it with its own words.

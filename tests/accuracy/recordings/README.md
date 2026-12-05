# Real-voice accuracy sessions

Sessions recorded on the Accuracy page (`/accuracy`, "Test it with your own voice") with a real
voice through real Chrome. Save a session there and put the downloaded `.json` file here.

`tests/accuracy.test.ts` replays every file: each line that came out right when it was recorded
must still come out right, so a change that breaks something a real voice once did is caught.
Each file keeps what Chrome heard (its three guesses), not the audio.

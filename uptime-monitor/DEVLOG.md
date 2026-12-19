# Development log: Code0 usage

Rule for this file: write each entry the same day, with what actually happened.
Leave a field blank rather than guess. Add the Code0 version and provider/model used.

- Code0 version: ____
- Provider / model: ____

## Activity 1: Design plan (Planned mode)
- Prompt: <paste the prompt you used>
- Code0 produced:
- What I verified:
- What I changed or rejected:
- Outcome:

## Activity 2: Pinger worker (`server/src/workers/pinger.js`)
- Prompt: Implement pingService(service), startWorker() and stopWorker() in workers/pinger.js following the contract in the file comment.
- Code0 produced:
- What I verified (slow endpoint, overlapping checks, timeout, restart):
- What I changed or rejected (include a short before/after diff):
- Outcome:

## Activity 3: Create-service endpoint and security review
- Prompt: Implement createService in serviceController.js and parseCreateService in serviceValidator.js following the comments.
- Code0 produced:
- What I verified (try http://localhost:27017, http://169.254.169.254, file:// URLs, duplicates, missing fields):
- Security Reviewer: prompt, findings, which I agreed with, who found what first:
- What I changed or rejected:
- Outcome:

## Activity 4: Debugging (only a bug I really hit; otherwise use PR Reviewer and say so)
- Bug / failing test:
- Prompt:
- Was the diagnosis right?
- What I changed or rejected:
- Outcome:

## Activity 5: Tests
- Prompt: Have the Test Writer write Jest tests for services/incidentTransitions.js, services/incidentService.js and services/statsService.js (toUptimePct, getOverview), using mongodb-memory-server.
- Code0 produced:
- Expected values I worked out by hand first:
- What I changed or rejected:
- Outcome:

---
name: write-step-guide
description: Write a step-by-step guide for a new roadmap step where I implement the AWS infrastructure myself. Use when starting a new infra step (new stack, construct or AWS service).
---

# Write a step guide

The goal is that I learn AWS by writing the CDK myself. The guide teaches, it
does not hand over finished code.

1. Read the current code in `infra/` and the parts of `apps/` the step touches.
2. Check prices and service limits on the official AWS pages, never from memory.
3. Write the guide as numbered sub-steps (`<step>.1`, `<step>.2`, ...). Each one
   says what to build, why, which CDK construct and props matter, and how to
   check it worked (`cdk diff`, console, a curl).
4. Give short code hints only where the CDK API is non-obvious. Never the whole
   stack.
5. List the design decisions I need to make, each with a recommendation.
6. End with how to test the whole step and what it costs per month.
7. Logic and frontend code for the step can be written by the agent, uncommitted.

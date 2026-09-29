# Decision 1: Project Structure and Technology Stack

**Status:** Accepted  
**Date:** September 2026

## Context

ClearTech includes a frontend, backend, and shared TypeScript code.

Since the project is being developed by a small team, we wanted to keep the repository structure and development setup relatively simple.

## Decision

We will keep the project in one repository using npm workspaces.

The main structure is:

```text
apps/api        NestJS backend
apps/web        React frontend
packages/shared Shared TypeScript code
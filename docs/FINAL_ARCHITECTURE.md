# NEO OS Final Architecture

## Applications
- `apps/web`: React + TypeScript command center
- `apps/api`: Express + MongoDB authenticated API
- `apps/desktop`: Electron desktop control boundary

## Major subsystems
1. Authentication and user ownership
2. Streaming AI conversation
3. Voice input/output and wake phrases
4. Memory brain
5. Secure tool registry
6. Desktop action bridge
7. Vision analysis
8. Project intelligence and patch system
9. Study and career tracking
10. Tasks and automations
11. Multi-agent orchestration
12. Connector framework
13. Local AI configuration

## Security boundaries
- No unrestricted renderer Node.js access
- No arbitrary shell execution
- Explicit confirmation for file mutation
- Selected-workspace path containment
- No fake connector success
- No permanent microphone recording
- No automatic screen capture
- Input validation and ownership checks

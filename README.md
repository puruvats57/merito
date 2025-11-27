# Heartbeat Monitoring System

## Setup

No installation required. Node.js >= 12.0.0 is needed.

```bash
# Verify Node.js is installed
node --version
```

## Run Main Solution

```bash
node main.js <events_file> <expected_interval_seconds> <allowed_misses>
```

**Example:**
```bash
node main.js events.json 60 3
```

## Run Test Cases

```bash
node test.js
```

Or:

```bash
npm test
```

import { z } from 'zod'

// Both front ends and the team Worker disallow dynamic code generation.
// Configure Zod before constructing schemas to skip its eval capability probe.
z.config({ jitless: true })
export { z }

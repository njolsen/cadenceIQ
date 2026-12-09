// Vercel turns each file in api/ into a serverless function. This one serves the whole
// Express app (server/server.cjs): vercel.json sends /api/* and /auth/* here (CIQ-17).
// Locally, `npm run api` runs the same app as a normal server.
import app from '../server/server.cjs'

export default app

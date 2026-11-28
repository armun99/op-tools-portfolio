import './src/bootstrap/loadEnv.js';

console.log(`[@op-tools/my-service] starting (DB_HOST=${process.env.DB_HOST ?? 'unset'})`);

// Long-running worker or HTTP server entry point

require('dotenv').config();

const { validateConfig } = require('./config');
const { connectDb, disconnectDb } = require('./db');
const app = require('./app');

async function start() {
  try {
    validateConfig();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  const port = Number(process.env.PORT || 8000);
  await connectDb();
  const server = app.listen(port, process.env.HOST || '127.0.0.1', (error) => {
    if (error) {
      console.error('Unable to listen on configured port.');
      process.exitCode = 1;
      void disconnectDb();
    } else {
      console.log('API listening on port', port);
    }
  });
  const shutdown = () => {
    server.close(() =>
      disconnectDb().catch(() => {
        process.exitCode = 1;
      })
    );
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

start().catch(async (error) => {
  console.error(
    'API startup failed. Check PostgreSQL settings and permissions.',
    error.code || error.name
  );
  process.exitCode = 1;
  await disconnectDb();
});

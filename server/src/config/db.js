import mongoose from 'mongoose';

let isConnecting = false;

export async function connectDatabase(uri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (isConnecting) {
    return mongoose.connection;
  }
  isConnecting = true;
  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
    });
    return mongoose.connection;
  } finally {
    isConnecting = false;
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function getDatabaseStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  const readyState = mongoose.connection.readyState;
  return {
    readyState,
    status: states[readyState] || 'unknown',
    connected: readyState === 1,
    host: readyState === 1 ? mongoose.connection.host : undefined,
    name: readyState === 1 ? mongoose.connection.name : undefined,
  };
}

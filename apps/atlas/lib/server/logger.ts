import pino from 'pino';

const sink = {
  write(chunk: string) {
    console.error(chunk.trimEnd());
  },
};

export const atlasLogger = pino(
  {
    level: process.env.LOG_LEVEL ?? 'info',
    base: { service: 'noesis-atlas' },
    redact: {
      paths: ['authorization', 'cookie', 'token', 'secret', '*.authorization', '*.cookie', '*.token', '*.secret'],
      censor: '[Redacted]',
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  },
  sink,
);


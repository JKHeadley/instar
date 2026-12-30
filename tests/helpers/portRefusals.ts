import { subscribe } from 'node:diagnostics_channel';

/**
 * Collects from now on what the system said to every `listen` that failed, with its port ("listen EADDRINUSE:
 * address already in use 127.0.0.1:26123"). For the message of an assertion on a program that itself only
 * answers that it does not listen: without it a taken port looks like a fault of the program.
 */
export function portRefusals(): () => string {
  const said: string[] = [];
  subscribe('tracing:net.server.listen:error', (message) => { said.push(String((message as { error?: Error }).error?.message)); });
  return () => said.join('; ') || 'no port was refused';
}

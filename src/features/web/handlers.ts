import type { Handlers } from '../../ui/actions';
import { acceptWeb, openWeb, rejectWeb, simulateWeb } from './web';

export const handlers: Handlers = {
  webopen: () => openWeb(),
  webok: ({ d }) => acceptWeb(d.id || ''),
  webno: ({ d }) => rejectWeb(d.id || ''),
  websim: () => simulateWeb(),
};

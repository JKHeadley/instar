import { parentPort, workerData } from 'node:worker_threads';
import { readChiefOfStaffDashboardJournal } from './ChiefOfStaffDashboardJournal.js';

parentPort!.postMessage(readChiefOfStaffDashboardJournal(workerData));

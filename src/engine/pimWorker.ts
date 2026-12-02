import {
  AnalysisSettings,
  BandDef,
  Carrier,
  CustomVictim,
  PathRelationType,
} from '../data/types';
import { analyzeSite, sweepCarrierFrequency } from './pimEngine';

export type WorkerRequest =
  | {
      type: 'ANALYZE';
      requestId: number;
      carriers: Carrier[];
      customVictims: CustomVictim[];
      customBands: BandDef[];
      pathRelations: Record<string, PathRelationType>;
      settings: AnalysisSettings;
    }
  | {
      type: 'OPTIMIZE';
      requestId: number;
      targetCarrierId: string;
      stepMHz: number;
      carriers: Carrier[];
      customVictims: CustomVictim[];
      customBands: BandDef[];
      pathRelations: Record<string, PathRelationType>;
      settings: AnalysisSettings;
    };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'ANALYZE') {
      self.postMessage({ type: 'PROGRESS', kind: msg.type, requestId: msg.requestId, progress: 25 });
      const result = analyzeSite(
        msg.carriers,
        msg.customVictims,
        msg.customBands,
        msg.pathRelations,
        msg.settings
      );
      self.postMessage({ type: 'PROGRESS', kind: msg.type, requestId: msg.requestId, progress: 100 });
      self.postMessage({ type: 'ANALYZE_RESULT', requestId: msg.requestId, result });
    } else if (msg.type === 'OPTIMIZE') {
      self.postMessage({ type: 'PROGRESS', kind: msg.type, requestId: msg.requestId, progress: 20 });
      const result = sweepCarrierFrequency(
        msg.targetCarrierId,
        msg.stepMHz,
        msg.carriers,
        msg.customVictims,
        msg.customBands,
        msg.pathRelations,
        msg.settings
      );
      self.postMessage({ type: 'PROGRESS', kind: msg.type, requestId: msg.requestId, progress: 100 });
      self.postMessage({ type: 'OPTIMIZE_RESULT', requestId: msg.requestId, result });
    }
  } catch (err: unknown) {
    self.postMessage({
      type: 'ERROR',
      requestId: msg.requestId,
      kind: msg.type,
      error: err instanceof Error ? err.message : 'Calculation error in worker',
    });
  }
};

import type { AIResultMeta } from '../ai/client';
import type { AIErrorCode } from '../ai/errors';
import type { DmResponse } from '../ai/schema';

export interface PendingAction {
  action: string;
  tag: string | null;
}

export interface TurnErrorInfo {
  code: AIErrorCode;
  message: string;
  hint?: string;
  detail?: string;
}

export interface ChronicleTurn {
  id: string;
  action: string;
  tag: string | null;
  createdAt: string;
  status: 'pending' | 'complete' | 'error';
  response?: DmResponse;
  meta?: AIResultMeta;
  error?: TurnErrorInfo;
}

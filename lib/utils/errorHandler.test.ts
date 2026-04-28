import { describe, it, expect, vi } from 'vitest';
import { handleApiError, AppError } from './errorHandler';
import { NextResponse } from 'next/server';

// Mock NextResponse
vi.mock('next/server', () => ({
  NextResponse: {
    json: vi.fn((body, init) => ({
      json: async () => body,
      status: init?.status || 200,
    })),
  },
}));

describe('errorHandler', () => {
  it('should handle AppError with correct status and message', () => {
    const error = new AppError('Resource not found', 404);
    const response = handleApiError(error);

    expect(NextResponse.json).toHaveBeenCalledWith(
      { error: 'Resource not found' },
      { status: 404 }
    );
  });

  it('should handle unexpected errors with status 500', () => {
    const error = new Error('Something went wrong');
    const response = handleApiError(error);

    expect(NextResponse.json).toHaveBeenCalledWith(
      { error: 'Erreur interne du serveur' },
      { status: 500 }
    );
  });

  it('should handle Joi validation errors', () => {
    const joiError = { isJoi: true, details: [{ message: 'email is required' }] };
    const response = handleApiError(joiError);

    expect(NextResponse.json).toHaveBeenCalledWith(
      { error: 'Données invalides', details: joiError.details },
      { status: 400 }
    );
  });
});

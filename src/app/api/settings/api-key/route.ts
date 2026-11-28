import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const apiKey = process.env.API_SECRET_KEY || '';
  return NextResponse.json({
    configured: Boolean(apiKey),
    apiKey: apiKey
      ? `${apiKey.slice(0, 4)}${'•'.repeat(Math.min(16, Math.max(0, apiKey.length - 4)))}`
      : '',
    hasKey: Boolean(apiKey),
  });
}

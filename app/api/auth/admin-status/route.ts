import { NextRequest, NextResponse } from 'next/server';
import { verifyIdToken } from '@/lib/firebase/admin';
import { isUserAdmin } from '@/lib/admin';

export const dynamic = 'force-dynamic';

/**
 * GET /api/auth/admin-status
 * Server-side check so admin email lists are never exposed in client JavaScript.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ isAdmin: false }, { status: 401 });
  }

  const token = authHeader.substring(7);
  try {
    const decoded = await verifyIdToken(token);
    const isAdmin = Boolean(
      decoded.email &&
        decoded.emailVerified &&
        isUserAdmin(decoded.email)
    );
    return NextResponse.json({ isAdmin });
  } catch {
    return NextResponse.json({ isAdmin: false }, { status: 401 });
  }
}

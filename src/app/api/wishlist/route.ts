import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getRootStore, saveUserStores } from '@/lib/mock-data';
import { detectStoreName } from '@/lib/product-scraper';
import type { WishlistItem, WishlistPriority } from '@/lib/types';

export const dynamic = 'force-dynamic';

function mapWishlistRow(row: Record<string, unknown>): WishlistItem {
  const toNum = (v: unknown) =>
    v !== null && v !== undefined && Number.isFinite(Number(v))
      ? Number(v)
      : null;

  return {
    id: String(row.id),
    title: String(row.title || ''),
    url: (row.url as string) || null,
    image_url: (row.image_url as string) || null,
    store_name: (row.store_name as string) || null,
    initial_price: toNum(row.initial_price),
    current_price: toNum(row.current_price),
    previous_price: toNum(row.previous_price),
    target_price: toNum(row.target_price),
    lowest_price: toNum(row.lowest_price),
    priority:
      row.priority === 'alta' || row.priority === 'baixa' ? row.priority : 'media',
    notes: (row.notes as string) || null,
    added_by: row.added_by === 'julia' ? 'julia' : 'matheus',
    status: row.status === 'bought' ? 'bought' : 'wanted',
    bought_at: (row.bought_at as string) || null,
    shared_group_id: (row.shared_group_id as string) || null,
    last_checked_at: (row.last_checked_at as string) || null,
    created_at: (row.created_at as string) || undefined,
    updated_at: (row.updated_at as string) || undefined,
  };
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isSupabaseConfigured()) {
      const root = getRootStore();
      const list = [...(root.coupleWishlist || [])].sort((a, b) => {
        if (a.status !== b.status) return a.status === 'wanted' ? -1 : 1;
        return (b.updated_at || b.created_at || '').localeCompare(
          a.updated_at || a.created_at || ''
        );
      });
      return NextResponse.json({ items: list });
    }

    const supabase = createServerClient();
    const { data, error } = await supabase
      .from('couple_wishlist')
      .select('*')
      .order('status', { ascending: false })
      .order('updated_at', { ascending: false });

    if (error) {
      if (
        error.message.toLowerCase().includes('couple_wishlist') ||
        error.code === '42P01'
      ) {
        return NextResponse.json({ items: [], migrationRequired: true });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      items: (data || []).map((r) => mapWishlistRow(r as Record<string, unknown>)),
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const rawUrl = typeof body?.url === 'string' && body.url.trim() ? body.url.trim() : null;
    const rawImage =
      typeof body?.image_url === 'string' && body.image_url.trim()
        ? body.image_url.trim()
        : null;
    let storeName =
      typeof body?.store_name === 'string' && body.store_name.trim()
        ? body.store_name.trim()
        : null;
    if (!storeName && rawUrl) {
      try {
        storeName = detectStoreName(new URL(rawUrl).hostname);
      } catch {
        // ignore invalid url for store label
      }
    }

    if (!title) {
      return NextResponse.json({ error: 'Título é obrigatório' }, { status: 400 });
    }

    const currentPrice =
      body?.current_price !== undefined &&
      body?.current_price !== null &&
      body?.current_price !== '' &&
      Number.isFinite(Number(body.current_price)) &&
      Number(body.current_price) > 0
        ? Math.round(Number(body.current_price) * 100) / 100
        : null;

    const targetPrice =
      body?.target_price !== undefined &&
      body?.target_price !== null &&
      body?.target_price !== '' &&
      Number.isFinite(Number(body.target_price)) &&
      Number(body.target_price) > 0
        ? Math.round(Number(body.target_price) * 100) / 100
        : null;

    const priority: WishlistPriority =
      body?.priority === 'alta' || body?.priority === 'baixa' ? body.priority : 'media';
    const notes = typeof body?.notes === 'string' && body.notes.trim() ? body.notes.trim() : null;

    if (!isSupabaseConfigured()) {
      const root = getRootStore();
      if (!Array.isArray(root.coupleWishlist)) root.coupleWishlist = [];
      const now = new Date().toISOString();
      const item: WishlistItem = {
        id: `wish-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        url: rawUrl,
        image_url: rawImage,
        store_name: storeName,
        initial_price: currentPrice,
        current_price: currentPrice,
        previous_price: null,
        target_price: targetPrice,
        lowest_price: currentPrice,
        priority,
        notes,
        added_by: user.id,
        status: 'wanted',
        bought_at: null,
        shared_group_id: null,
        last_checked_at: rawUrl && currentPrice ? now : null,
        created_at: now,
        updated_at: now,
      };
      root.coupleWishlist.unshift(item);
      saveUserStores();
      return NextResponse.json(item, { status: 201 });
    }

    const supabase = createServerClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('couple_wishlist')
      .insert({
        title,
        url: rawUrl,
        image_url: rawImage,
        store_name: storeName,
        initial_price: currentPrice,
        current_price: currentPrice,
        previous_price: null,
        target_price: targetPrice,
        lowest_price: currentPrice,
        priority,
        notes,
        added_by: user.id,
        status: 'wanted',
        last_checked_at: rawUrl && currentPrice ? now : null,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(mapWishlistRow(data as Record<string, unknown>), {
      status: 201,
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

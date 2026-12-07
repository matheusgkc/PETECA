import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getRootStore, saveUserStores } from '@/lib/mock-data';
import { sanitizeExternalUrl, sanitizeWishlistImageUrl } from '@/lib/utils';

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();

    if (!isSupabaseConfigured()) {
      const root = getRootStore();
      const list = root.coupleWishlist || [];
      const idx = list.findIndex((i) => i.id === params.id);
      if (idx === -1) {
        return NextResponse.json({ error: 'Item not found' }, { status: 404 });
      }
      const prev = list[idx];
      const next = { ...prev };

      if (typeof body.title === 'string' && body.title.trim()) {
        next.title = body.title.trim();
      }
      if ('url' in body) next.url = sanitizeExternalUrl(body.url);
      if ('image_url' in body) next.image_url = sanitizeWishlistImageUrl(body.image_url);
      if ('store_name' in body) next.store_name = body.store_name || null;
      if ('priority' in body) next.priority = body.priority;
      if ('notes' in body) next.notes = body.notes || null;
      if ('target_price' in body) {
        next.target_price =
          body.target_price !== null && body.target_price !== '' && Number(body.target_price) > 0
            ? Number(body.target_price)
            : null;
      }
      if ('current_price' in body) {
        const nextPrice =
          body.current_price !== null && body.current_price !== '' && Number(body.current_price) > 0
            ? Math.round(Number(body.current_price) * 100) / 100
            : null;
        if (nextPrice !== null && prev.current_price && nextPrice !== prev.current_price) {
          next.previous_price = prev.current_price;
        }
        if (nextPrice !== null && !prev.initial_price) {
          next.initial_price = nextPrice;
        }
        if (
          nextPrice !== null &&
          (!prev.lowest_price || nextPrice < prev.lowest_price)
        ) {
          next.lowest_price = nextPrice;
        }
        next.current_price = nextPrice;
      }
      if (body.status === 'bought' || body.status === 'wanted') {
        next.status = body.status;
        next.bought_at = body.status === 'bought' ? new Date().toISOString() : null;
      }
      if ('shared_group_id' in body) {
        next.shared_group_id = body.shared_group_id || null;
      }
      next.updated_at = new Date().toISOString();
      list[idx] = next;
      saveUserStores();
      return NextResponse.json(next);
    }

    const supabase = createServerClient();
    const { data: prev } = await supabase
      .from('couple_wishlist')
      .select('*')
      .eq('id', params.id)
      .maybeSingle();

    if (!prev) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.title === 'string' && body.title.trim()) {
      updates.title = body.title.trim();
    }
    if ('url' in body) updates.url = sanitizeExternalUrl(body.url);
    if ('image_url' in body) updates.image_url = sanitizeWishlistImageUrl(body.image_url);
    if ('store_name' in body) updates.store_name = body.store_name || null;
    if (body.priority === 'alta' || body.priority === 'media' || body.priority === 'baixa') {
      updates.priority = body.priority;
    }
    if ('notes' in body) updates.notes = body.notes || null;
    if ('target_price' in body) {
      updates.target_price =
        body.target_price !== null && body.target_price !== '' && Number(body.target_price) > 0
          ? Number(body.target_price)
          : null;
    }
    if ('current_price' in body) {
      const nextPrice =
        body.current_price !== null && body.current_price !== '' && Number(body.current_price) > 0
          ? Math.round(Number(body.current_price) * 100) / 100
          : null;
      const prevCurrent = prev.current_price !== null ? Number(prev.current_price) : null;
      const prevLowest = prev.lowest_price !== null ? Number(prev.lowest_price) : null;
      if (nextPrice !== null && prevCurrent !== null && nextPrice !== prevCurrent) {
        updates.previous_price = prevCurrent;
      }
      if (nextPrice !== null && prev.initial_price === null) {
        updates.initial_price = nextPrice;
      }
      if (nextPrice !== null && (prevLowest === null || nextPrice < prevLowest)) {
        updates.lowest_price = nextPrice;
      }
      updates.current_price = nextPrice;
    }
    if (body.status === 'bought' || body.status === 'wanted') {
      updates.status = body.status;
      updates.bought_at = body.status === 'bought' ? new Date().toISOString() : null;
    }
    if ('shared_group_id' in body) {
      updates.shared_group_id = body.shared_group_id || null;
    }

    const { data, error } = await supabase
      .from('couple_wishlist')
      .update(updates)
      .eq('id', params.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ...data,
      initial_price: data.initial_price !== null ? Number(data.initial_price) : null,
      current_price: data.current_price !== null ? Number(data.current_price) : null,
      previous_price: data.previous_price !== null ? Number(data.previous_price) : null,
      target_price: data.target_price !== null ? Number(data.target_price) : null,
      lowest_price: data.lowest_price !== null ? Number(data.lowest_price) : null,
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isSupabaseConfigured()) {
      const root = getRootStore();
      root.coupleWishlist = (root.coupleWishlist || []).filter(
        (i) => i.id !== params.id
      );
      saveUserStores();
      return NextResponse.json({ success: true });
    }

    const supabase = createServerClient();
    const { error } = await supabase
      .from('couple_wishlist')
      .delete()
      .eq('id', params.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

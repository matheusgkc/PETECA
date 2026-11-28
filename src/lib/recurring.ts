import { NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import type { UserId } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';

export function calculateNextDate(currentDate: string, interval: string): string {
  const date = new Date(currentDate + 'T12:00:00');
  switch (interval) {
    case 'daily':
      date.setDate(date.getDate() + 1);
      break;
    case 'weekly':
      date.setDate(date.getDate() + 7);
      break;
    case 'monthly':
      date.setMonth(date.getMonth() + 1);
      break;
    case 'yearly':
      date.setFullYear(date.getFullYear() + 1);
      break;
  }
  return date.toISOString().split('T')[0];
}

export async function processRecurringForUser(userId: UserId) {
  try {
    const today = new Date().toISOString().split('T')[0];

    if (!isSupabaseConfigured()) {
      const store = getUserStore(userId);
      let processed = 0;
      for (const t of store.recurringTemplates) {
        if (t.is_active && t.next_date <= today) {
          store.transactions.unshift({
            id: `tx-rec-${Date.now()}-${processed}`,
            type: t.type,
            amount: t.amount,
            description: t.description,
            category_id: t.category_id,
            category: t.category,
            merchant: null,
            date: t.next_date,
            time: '08:00:00',
            is_fixed: t.type === 'expense',
            is_recurring: true,
            recurrence_interval: t.recurrence_interval,
            recurrence_day: t.recurrence_day,
            source: 'recurring',
            notes: 'Lançamento recorrente processado',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
          t.next_date = calculateNextDate(t.next_date, t.recurrence_interval);
          processed++;
        }
      }
      if (processed > 0) {
        saveUserStores();
      }
      return NextResponse.json({ processed });
    }

    const supabase = createServerClient();
    const { data: dueTemplates, error } = await supabase
      .from('recurring_templates')
      .select('*')
      .eq('user_id', userId)
      .lte('next_date', today)
      .eq('is_active', true);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let processed = 0;
    for (const template of dueTemplates || []) {
      const { error: txError } = await supabase.from('transactions').insert({
        user_id: userId,
        type: template.type,
        amount: template.amount,
        description: template.description,
        category_id: template.category_id,
        date: template.next_date,
        time: new Date().toTimeString().split(' ')[0],
        is_fixed: template.type === 'expense',
        is_recurring: true,
        recurrence_interval: template.recurrence_interval,
        source: 'recurring',
      });

      if (!txError) {
        const nextDate = calculateNextDate(
          template.next_date,
          template.recurrence_interval
        );
        await supabase
          .from('recurring_templates')
          .update({ next_date: nextDate })
          .eq('id', template.id)
          .eq('user_id', userId);
        processed++;
      }
    }

    return NextResponse.json({ processed });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

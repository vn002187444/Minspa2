import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import { getAutoSeoSecret, verifyBearerAuth } from '@/lib/autoseo-partner';

export const dynamic = 'force-dynamic';

export async function DELETE(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const secret = getAutoSeoSecret();
  if (!verifyBearerAuth(req.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  try {
    const supabase = await createClient();
    // Soft-delete by unpublishing; fallback to hard delete if column missing.
    const soft = await supabase
      .from('blogs')
      .update({ published: false, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id')
      .maybeSingle();

    if (!soft.error) {
      try {
        revalidateTag('blog-posts', 'max');
        revalidatePath('/');
        revalidatePath('/blog');
        revalidatePath('/sitemap.xml');
      } catch {}
      return NextResponse.json({ success: true, id, archived: true });
    }

    if (soft.error.code !== '42703') {
      return NextResponse.json({ success: false, error: soft.error.message }, { status: 500 });
    }
    const hard = await supabase.from('blogs').delete().eq('id', id).select('id').maybeSingle();
    if (hard.error) {
      return NextResponse.json({ success: false, error: hard.error.message }, { status: 500 });
    }
    try {
      revalidateTag('blog-posts', 'max');
      revalidatePath('/');
      revalidatePath('/blog');
      revalidatePath('/sitemap.xml');
    } catch {}
    return NextResponse.json({ success: true, id, deleted: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Internal error' }, { status: 500 });
  }
}

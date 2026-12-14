/**
 * Legacy Min Dance Studio AutoSEO generator.
 * Disabled so off-niche dance posts are no longer published into Min Nail & Hair's beauty blog.
 */
export async function runDanceSeo(_opts?: { force?: boolean }): Promise<{ success: boolean; message: string }> {
  return {
    success: false,
    message: 'Dance SEO disabled: Min Nail & Hair blog strictly accepts beauty/spa/nail/hair posts only.',
  };
}

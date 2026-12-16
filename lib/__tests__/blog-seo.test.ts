import { describe, expect, it } from 'vitest';
import { cleanBlogTitle, formatSeoTitle } from '@/lib/utils';

describe('Blog SEO title formatting', () => {
  it('strips trailing Min Nail & Hair brand variants', () => {
    expect(cleanBlogTitle('Chăm sóc móng khỏe | Min Nail & Hair')).toBe('Chăm sóc móng khỏe');
    expect(cleanBlogTitle('Phục hồi da sau peel - Min Nail & Hai')).toBe('Phục hồi da sau peel');
  });

  it('appends brand suffix when total length stays within 60 characters', () => {
    const res = formatSeoTitle('Chăm sóc da mùa hanh khô', 'Min Nail & Hair', 60);
    expect(res).toBe('Chăm sóc da mùa hanh khô - Min Nail & Hair');
    expect(res.length).toBeLessThanOrEqual(60);
  });

  it('omits brand suffix when cleaned title already fills budget (<= 60 chars)', () => {
    const title = 'Gội đầu dưỡng sinh bấm huyệt cổ vai gáy giảm căng thẳng';
    const res = formatSeoTitle(title, 'Min Nail & Hair', 60);
    expect(res).toBe(title);
    expect(res.length).toBeLessThanOrEqual(60);
  });

  it('truncates long titles cleanly on a word boundary <= 60 characters', () => {
    const longTitle =
      'Quy trình phục hồi hàng rào bảo vệ da sau peel và laser chuẩn y khoa - Min Nail & Hair';
    const res = formatSeoTitle(longTitle, 'Min Nail & Hair', 60);
    expect(res.length).toBeLessThanOrEqual(60);
    expect(res).toBe('Quy trình phục hồi hàng rào bảo vệ da sau peel và laser');
  });
});

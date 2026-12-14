import { describe, it, expect } from 'vitest';
import {
  isBeautyNichePost,
  extractCategorySlug,
  resolveBlogCategory,
  matchesBlogCategory,
  detectBlogCategory,
} from '../blog-niche';
import { cleanBlogTitle } from '../utils';

describe('isBeautyNichePost', () => {
  it('accepts valid P4 beauty/spa/nail/hair articles', () => {
    expect(
      isBeautyNichePost({
        title: 'Quy trình phục hồi hàng rào bảo vệ da sau peel và laser chuẩn y khoa',
        slug: 'quy-trinh-phuc-hoi-hang-rao-bao-ve-da-sau-peel-va-laser-p4',
        keywords: 'cham-soc-da, phục hồi da',
      })
    ).toBe(true);

    expect(
      isBeautyNichePost({
        title: 'Cách chọn sơn gel an toàn và chăm sóc móng tay chắc khỏe không bị mỏng yếu',
        slug: 'cach-chon-son-gel-an-toan-va-cham-soc-mong-tay-chac-khoe-p4',
        keywords: 'cham-soc-mong, sơn gel',
      })
    ).toBe(true);

    expect(
      isBeautyNichePost({
        title: 'Gội đầu dưỡng sinh kết hợp bấm huyệt cổ vai gáy giúp giảm căng thẳng thế nào?',
        slug: 'goi-dau-duong-sinh-bam-huyet-co-vai-gay-giam-cang-thang-p4',
        keywords: 'duong-sinh, gội đầu dưỡng sinh',
      })
    ).toBe(true);
  });

  it('rejects residual off-niche dance studio and non-beauty articles', () => {
    expect(
      isBeautyNichePost({
        title: 'Học Nhảy Tại Lavita Charm: Nâng Cao Tự Tin Cho Thanh Thiếu Niên',
        slug: 'hoc-nhay-tai-lavita-charm-nang-cao-tu-tin-cho-thanh-thieu-nien',
        image_alt:
          'Bốn chàng trai nhảy giữa không trung trước tòa nhà ban ngày tại Min Nail & Hair Lavita Charm Thủ Đức',
        keywords: 'dance, khiêu vũ, nhảy, Min Dance Studio, Thủ Đức, Lavita Charm',
      })
    ).toBe(false);

    expect(
      isBeautyNichePost({
        title: 'Dance Fitness Lavita Charm: Nhảy Giảm Cân Hiệu Quả Tại Thủ Đức',
        slug: 'dance-fitness-lavita-charm-nhay-giam-can-hieu-qua-tai-thu-duc',
      })
    ).toBe(false);

    expect(
      isBeautyNichePost({
        title: 'Bitcoin rally hits new high in crypto market',
        slug: 'bitcoin-rally-crypto',
      })
    ).toBe(false);
  });
});

describe('extractCategorySlug and resolveBlogCategory', () => {
  it('supports UAPP category objects, JSON strings, and plain slugs', () => {
    expect(extractCategorySlug({ slug: 'cham-soc-mong', name: 'Chăm Sóc Móng' })).toBe('cham-soc-mong');
    expect(extractCategorySlug('{"slug":"duong-sinh"}')).toBe('duong-sinh');
    expect(extractCategorySlug('Chăm sóc móng')).toBe('cham-soc-mong');

    expect(resolveBlogCategory('cham-soc-mong')?.slug).toBe('cham-soc-mong');
    expect(resolveBlogCategory('duong-sinh')?.slug).toBe('duong-sinh');
    expect(resolveBlogCategory('goi-dau')?.slug).toBe('duong-sinh');
  });
});

describe('matchesBlogCategory', () => {
  const nailPost = {
    title: 'Cách chọn sơn gel an toàn và chăm sóc móng tay chắc khỏe không bị mỏng yếu',
    slug: 'cach-chon-son-gel-an-toan-va-cham-soc-mong-tay-chac-khoe-p4',
    summary: 'Bí quyết chọn sơn gel an toàn cho móng tay.',
    keywords: 'sơn gel, móng tay',
  };
  const hairSpaPost = {
    title: 'Gội đầu dưỡng sinh kết hợp bấm huyệt cổ vai gáy giúp giảm căng thẳng thế nào?',
    slug: 'goi-dau-duong-sinh-bam-huyet-co-vai-gay-giam-cang-thang-p4',
    summary: 'Gội đầu dưỡng sinh thảo dược thư giãn.',
    keywords: 'gội đầu dưỡng sinh, bấm huyệt',
  };
  const skinPost = {
    title: 'Quy trình phục hồi hàng rào bảo vệ da sau peel và laser chuẩn y khoa',
    slug: 'quy-trinh-phuc-hoi-hang-rao-bao-ve-da-sau-peel-va-laser-p4',
    summary: 'Phục hồi da sau peel.',
    keywords: 'phục hồi da, skincare',
    category: { slug: 'cham-soc-da' },
  };

  it('filters distinctly by sub-category', () => {
    expect(matchesBlogCategory(nailPost, 'cham-soc-mong')).toBe(true);
    expect(matchesBlogCategory(hairSpaPost, 'cham-soc-mong')).toBe(false);
    expect(matchesBlogCategory(skinPost, 'cham-soc-mong')).toBe(false);

    expect(matchesBlogCategory(hairSpaPost, 'duong-sinh')).toBe(true);
    expect(matchesBlogCategory(nailPost, 'duong-sinh')).toBe(false);
    expect(matchesBlogCategory(skinPost, 'duong-sinh')).toBe(false);

    expect(matchesBlogCategory(skinPost, 'cham-soc-da')).toBe(true);
    expect(matchesBlogCategory(nailPost, 'cham-soc-da')).toBe(false);
  });

  it('detects display category badge for cards', () => {
    expect(detectBlogCategory(nailPost).name).toBe('Chăm Sóc Móng');
    expect(detectBlogCategory(hairSpaPost).name).toBe('Gội Đầu Dưỡng Sinh');
    expect(detectBlogCategory(skinPost).name).toBe('Chăm Sóc Da');
  });
  it('does not misclassify hair-wash posts mentioning "Min Nail & Hair" as cham-soc-mong', () => {
    const goiWithBrand = {
      title: 'Gội Đầu Dưỡng Sinh Giúp Ngủ Ngon Tại Thủ Đức',
      slug: 'goi-dau-duong-sinh-giup-ngu-ngon-tai-thu-duc-min-nail-hair',
      summary: 'Gội đầu dưỡng sinh tại Thủ Đức giúp thư giãn. Trải nghiệm ngay tại Min Nail & Hair!',
      keywords: 'gội đầu dưỡng sinh, Min Nail & Hair',
    };
    expect(matchesBlogCategory(goiWithBrand, 'duong-sinh')).toBe(true);
    expect(matchesBlogCategory(goiWithBrand, 'cham-soc-mong')).toBe(false);
    expect(detectBlogCategory(goiWithBrand).name).toBe('Gội Đầu Dưỡng Sinh');
  });
});

describe('cleanBlogTitle', () => {
  it('strips accidental trailing brand suffixes with or without &', () => {
    expect(cleanBlogTitle('Bài viết hay - Min Nail & Hair')).toBe('Bài viết hay');
    expect(cleanBlogTitle('Bài viết hay - Min Nail  Hair')).toBe('Bài viết hay');
    expect(cleanBlogTitle('Bài viết hay - Min Nail & Ha')).toBe('Bài viết hay');
    expect(cleanBlogTitle('Bài viết hay | Spa Min')).toBe('Bài viết hay');
  });
});

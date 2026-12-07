/*
 * Copyright (c) 2026 MyCompany LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

export type SellerPolicyKey = "operating-rules" | "packaging-standards";

export interface PolicySection {
  heading: { vi: string; en: string };
  points: Array<{ vi: string; en: string }>;
}

export interface SellerPolicyDocument {
  key: SellerPolicyKey;
  title: { vi: string; en: string };
  subtitle: { vi: string; en: string };
  updatedAt: { vi: string; en: string };
  sections: PolicySection[];
}

export const SELLER_POLICY_DOCUMENTS: Record<
  SellerPolicyKey,
  SellerPolicyDocument
> = {
  "operating-rules": {
    key: "operating-rules",
    title: {
      vi: "Quy chế hoạt động sàn thương mại điện tử HTK",
      en: "HTK Marketplace Operating Rules",
    },
    subtitle: {
      vi: "Áp dụng cho toàn bộ Nhà bán hàng (Gian hàng) đăng ký và kinh doanh trên hệ thống HTK.",
      en: "Applies to all Sellers (Shops) registered and operating on the HTK marketplace.",
    },
    updatedAt: {
      vi: "Cập nhật hiệu lực: 2026",
      en: "Effective: 2026",
    },
    sections: [
      {
        heading: {
          vi: "Điều 1. Điều kiện đăng ký và phê duyệt gian hàng",
          en: "Article 1. Shop Registration & Approval",
        },
        points: [
          {
            vi: "Nhà bán hàng cam kết cung cấp thông tin chính xác, trung thực gồm tên gian hàng, đường dẫn URL, email, số điện thoại liên hệ và địa chỉ kho lấy hàng thực tế.",
            en: "Sellers must provide accurate and truthful information including shop name, URL slug, contact email, phone number, and real pickup warehouse address.",
          },
          {
            vi: "Hồ sơ đăng ký sau khi gửi sẽ ở trạng thái Chờ duyệt (PENDING) và được Ban Quản trị HTK thẩm định trước khi kích hoạt hoạt động (ACTIVE).",
            en: "Submitted applications start in PENDING status and are reviewed by HTK Administrators before activation (ACTIVE).",
          },
          {
            vi: "Không sử dụng tên gian hàng, logo hoặc hình ảnh vi phạm bản quyền, gây nhầm lẫn với thương hiệu khác hoặc mạo danh Sàn HTK.",
            en: "Shop names, logos, and banners must not infringe trademarks, impersonate other brands, or misrepresent affiliation with HTK.",
          },
        ],
      },
      {
        heading: {
          vi: "Điều 2. Quy định về sản phẩm và danh mục",
          en: "Article 2. Product Listings & Categories",
        },
        points: [
          {
            vi: "Sản phẩm phải được niêm yết đúng danh mục. Nếu ngành hàng chưa có sẵn, Nhà bán hàng gửi đề xuất danh mục mới để Quản trị viên xem xét phê duyệt.",
            en: "Products must be listed under an appropriate category. If a needed category does not exist, Sellers may submit a category request for Admin approval.",
          },
          {
            vi: "Hình ảnh, mô tả, thông số kỹ thuật, giá bán và số lượng tồn kho phải minh bạch, trung thực và khớp với sản phẩm thực tế giao cho khách.",
            en: "Photos, descriptions, specifications, pricing, and stock counts must be clear, accurate, and match the physical items delivered.",
          },
          {
            vi: "Nghiêm cấm đăng bán hàng giả, hàng nhái, hàng cấm lưu hành theo pháp luật Việt Nam, hàng hết hạn sử dụng hoặc vi phạm quyền sở hữu trí tuệ.",
            en: "Counterfeit goods, illegal or restricted items under applicable law, expired products, and IP-infringing listings are strictly prohibited.",
          },
        ],
      },
      {
        heading: {
          vi: "Điều 3. Xử lý đơn hàng, thanh toán và đối soát",
          en: "Article 3. Order Fulfillment, Payments & Settlement",
        },
        points: [
          {
            vi: "Nhà bán hàng có trách nhiệm xác nhận đơn, chuẩn bị hàng và bàn giao đúng hẹn cho đối tác vận chuyển; hạn chế tối đa tỷ lệ hủy đơn do hết hàng hoặc giao trễ.",
            en: "Sellers must confirm orders promptly and hand parcels to shipping partners on schedule, minimizing cancellations due to stockouts or delays.",
          },
          {
            vi: "Hệ thống hỗ trợ thanh toán trực tuyến và thu hộ COD. Doanh thu đơn hàng được ghi nhận đối soát và giải ngân sau khi đơn giao thành công và hết thời hạn bảo vệ người mua.",
            en: "HTK supports online payments and COD. Order proceeds are reconciled and settled after successful delivery and expiration of the buyer protection window.",
          },
          {
            vi: "Nhà bán hàng tuân thủ quy định sử dụng mã giảm giá (voucher) và chương trình đồng tài trợ điểm tích lũy theo chính sách công bố trên sàn.",
            en: "Sellers agree to follow platform voucher rules and loyalty point co-funding policies as published on the marketplace.",
          },
        ],
      },
      {
        heading: {
          vi: "Điều 4. Giải quyết khiếu nại và tranh chấp 3 bên",
          en: "Article 4. 3-Party Dispute Resolution",
        },
        points: [
          {
            vi: "Khi Người mua mở khiếu nại kèm bằng chứng, Nhà bán hàng có tối đa 48 giờ để phản hồi (đồng ý hoàn tiền hoặc từ chối kèm giải trình rõ ràng).",
            en: "When a Buyer opens a dispute with evidence, the Seller has up to 48 hours to respond (accept refund or reject with supporting explanation).",
          },
          {
            vi: "Trường hợp hai bên không đạt thỏa thuận, Ban Quản trị HTK sẽ thẩm định độc lập bằng chứng từ đôi bên để phán quyết hoàn tiền cho Khách hoặc giải ngân cho Gian hàng.",
            en: "If no agreement is reached, HTK Administrators independently review evidence from both parties to either refund the Buyer or release funds to the Shop.",
          },
        ],
      },
      {
        heading: {
          vi: "Điều 5. Chế tài xử lý vi phạm",
          en: "Article 5. Enforcement & Violations",
        },
        points: [
          {
            vi: "Tùy mức độ vi phạm (bán hàng cấm, gian lận đơn hàng, giao sai/thiếu hàng nghiêm trọng, lạm dụng khuyến mãi...), HTK có quyền cảnh cáo, ẩn sản phẩm, tạm giữ giải ngân hoặc Tạm dừng gian hàng (SUSPENDED).",
            en: "Depending on violation severity (prohibited goods, order fraud, serious fulfillment failures, promotion abuse), HTK may issue warnings, hide listings, hold payouts, or suspend the shop (SUSPENDED).",
          },
          {
            vi: "Gian hàng bị tạm dừng có quyền gửi giải trình và khắc phục để Ban Quản trị xem xét khôi phục hoạt động.",
            en: "Suspended shops may submit remediation evidence for Administrators to review and restore shop status.",
          },
        ],
      },
    ],
  },
  "packaging-standards": {
    key: "packaging-standards",
    title: {
      vi: "Tiêu chuẩn đóng gói và kiểm hàng HTK",
      en: "HTK Packaging & Inspection Standards",
    },
    subtitle: {
      vi: "Quy chuẩn bắt buộc nhằm bảo vệ hàng hóa an toàn trong quá trình vận chuyển và đảm bảo quyền kiểm hàng minh bạch.",
      en: "Mandatory standards to protect goods in transit and ensure transparent parcel inspection upon delivery.",
    },
    updatedAt: {
      vi: "Cập nhật hiệu lực: 2026",
      en: "Effective: 2026",
    },
    sections: [
      {
        heading: {
          vi: "Điều 1. Quy chuẩn đóng gói theo từng nhóm sản phẩm",
          en: "Article 1. Packaging Standards by Product Category",
        },
        points: [
          {
            vi: "Hàng dễ vỡ (gốm sứ, thủy tinh, chai lọ, mỹ phẩm lỏng): Bọc riêng từng sản phẩm bằng 2–3 lớp xốp hơi (bubble wrap), chèn kín khoảng trống trong thùng carton cứng 3–5 lớp và dán nhãn cảnh báo \"Hàng dễ vỡ\".",
            en: "Fragile items (ceramics, glass, bottled liquids): Wrap each item individually with 2–3 layers of bubble wrap, fill empty voids inside a rigid 3–5 ply carton box, and attach a \"Fragile\" label.",
          },
          {
            vi: "Thiết bị điện tử, công nghệ: Giữ nguyên hộp gốc và tem niêm phong của nhà sản xuất (nếu có), bọc thêm chống sốc, chống ẩm và cố định chắc chắn để không xê dịch khi vận chuyển.",
            en: "Electronics & tech devices: Preserve original boxes and factory seals where applicable, add shockproof and moisture protection, and immobilize inside the outer carton.",
          },
          {
            vi: "Thời trang, dệt may, phụ kiện: Bọc trong túi zip hoặc túi nilon chống thấm trước khi cho vào túi niêm phong/hộp carton nhằm tránh ẩm mốc, rách hoặc bám bẩn.",
            en: "Apparel & accessories: Seal inside waterproof inner poly/zip bags before placing into a tamper-evident mailer or carton box to prevent moisture or staining.",
          },
          {
            vi: "Thực phẩm khô, nông sản: Đảm bảo bao bì kín nguyên vẹn, hiển thị rõ ngày sản xuất và hạn sử dụng còn đủ thời hạn lưu thông, có lớp lót chống va đập.",
            en: "Dry food & agricultural goods: Keep primary packaging intact and sealed, clearly showing manufacturing and expiry dates with impact-resistant outer cushioning.",
          },
        ],
      },
      {
        heading: {
          vi: "Điều 2. Quy định về niêm phong và nhãn vận đơn",
          en: "Article 2. Sealing & Shipping Labels",
        },
        points: [
          {
            vi: "Niêm phong nắp và đáy thùng chắc chắn bằng băng keo theo hình chữ H. Không tái sử dụng thùng carton rách nát, ẩm ướt hoặc còn sót mã vận đơn cũ.",
            en: "Seal top and bottom seams securely using H-taping. Do not reuse damaged, damp cartons or leave old shipping labels attached.",
          },
          {
            vi: "Dán phiếu gửi hàng / mã vận đơn phẳng, rõ nét trên bề mặt lớn nhất của kiện hàng; không dán băng keo đè mờ mã vạch hoặc thông tin người nhận.",
            en: "Affix the shipping label flat and legible on the largest surface; do not obscure barcodes or recipient details with tape.",
          },
        ],
      },
      {
        heading: {
          vi: "Điều 3. Lưu trữ bằng chứng đóng gói",
          en: "Article 3. Packing Evidence Records",
        },
        points: [
          {
            vi: "Khuyến nghị Nhà bán hàng quay video liên tục quá trình đóng gói (đặc biệt với đơn hàng giá trị cao hoặc dễ vỡ), thể hiện rõ tình trạng sản phẩm, mã vận đơn và kiện hàng sau khi niêm phong.",
            en: "Sellers are strongly advised to record continuous packing videos (especially for high-value or fragile orders) showing product condition, shipping label, and sealed parcel.",
          },
          {
            vi: "Lưu giữ bằng chứng đóng gói và biên bản bàn giao vận chuyển tối thiểu 14 ngày để làm căn cứ đối chiếu nếu phát sinh khiếu nại.",
            en: "Retain packing evidence and carrier handover receipts for at least 14 days to support any dispute investigation.",
          },
        ],
      },
      {
        heading: {
          vi: "Điều 4. Quy trình đồng kiểm và kiểm hàng khi giao nhận",
          en: "Article 4. Handover & Buyer Inspection Flow",
        },
        points: [
          {
            vi: "Tại kho lấy hàng, Nhà bán hàng đối chiếu đúng số lượng kiện, mã vận đơn và xác nhận bàn giao với nhân viên đối tác vận chuyển.",
            en: "At warehouse pickup, Sellers verify parcel counts and tracking IDs before confirming handover with the carrier.",
          },
          {
            vi: "Với đơn hàng hỗ trợ kiểm hàng trước khi thanh toán (COD), Người mua được mở gói kiểm tra ngoại quan, mẫu mã, màu sắc và số lượng trước mặt nhân viên giao hàng (không dùng thử, không bóc tem niêm phong bảo hành gốc).",
            en: "For COD orders permitting pre-payment inspection, Buyers may inspect exterior condition, model, color, and quantity in front of the courier (without testing or breaking factory warranty seals).",
          },
          {
            vi: "Nếu sản phẩm giao sai mẫu, thiếu số lượng hoặc vỡ hỏng do đóng gói không đạt chuẩn, Người mua có quyền từ chối nhận hàng ngay mà không chịu phí hoàn trả.",
            en: "If items are wrong, missing, or damaged due to substandard packaging, the Buyer may refuse delivery immediately without return shipping charges.",
          },
        ],
      },
      {
        heading: {
          vi: "Điều 5. Trách nhiệm bồi hoàn sự cố vận chuyển",
          en: "Article 5. Liability for Transit Damage",
        },
        points: [
          {
            vi: "Hư hỏng phát sinh do đóng gói không đúng quy chuẩn (thiếu chống sốc, chọn thùng không phù hợp, không dán cảnh báo hàng dễ vỡ) thuộc trách nhiệm của Nhà bán hàng.",
            en: "Damage caused by improper packaging (insufficient cushioning, inadequate box strength, missing fragile labels) is the Seller's responsibility.",
          },
          {
            vi: "Trường hợp kiện hàng đóng đúng tiêu chuẩn nhưng bị thất lạc hoặc hư hại do lỗi vận chuyển, HTK hỗ trợ phối hợp đơn vị vận chuyển bồi hoàn theo quy định hiện hành.",
            en: "If a properly packaged parcel is lost or damaged by the carrier, HTK assists in filing a carrier claim and compensation under prevailing shipping terms.",
          },
        ],
      },
    ],
  },
};

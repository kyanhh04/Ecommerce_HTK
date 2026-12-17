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

export type SellerPolicyKey =
  | "operating-rules"
  | "packaging-standards"
  | "for-sellers"
  | "about-us"
  | "review-policy"
  | "cod-support"
  | "contact-support"
  | "terms-of-service"
  | "privacy-policy";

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
  "for-sellers": {
    key: "for-sellers",
    title: { vi: "Bắt đầu bán hàng trên HTK", en: "Start selling on HTK" },
    subtitle: {
      vi: "Từ đăng ký gian hàng đến gửi đơn đầu tiên.",
      en: "From registering your shop to shipping your first order.",
    },
    updatedAt: { vi: "2026", en: "2026" },
    sections: [
      {
        heading: { vi: "Đăng ký gian hàng", en: "Register your shop" },
        points: [
          {
            vi: "Đăng nhập, chọn Đăng ký gian hàng và điền tên, đường dẫn gian hàng, email, số điện thoại cùng địa chỉ lấy hàng.",
            en: "Sign in, select Register your shop, and enter your shop name, URL, email, phone number and pickup address.",
          },
          {
            vi: "Kiểm tra thông tin và đọc quy chế trước khi gửi hồ sơ. Bạn có thể theo dõi trạng thái xét duyệt trong Kênh người bán.",
            en: "Check your details and read the operating rules before submitting. Track the application in Seller Center.",
          },
        ],
      },
      {
        heading: { vi: "Đăng sản phẩm đầu tiên", en: "List your first product" },
        points: [
          {
            vi: "Khi gian hàng được duyệt, vào Sản phẩm → Thêm sản phẩm. Chọn đúng danh mục, tải ảnh và mô tả đặc điểm mà người mua cần biết.",
            en: "Once approved, go to Products → Add product. Choose a category, upload photos and describe the features buyers need to know.",
          },
          {
            vi: "Nhập giá và tồn kho cho từng phân loại. Nếu chưa sẵn sàng bán, lưu sản phẩm ở trạng thái ẩn.",
            en: "Set a price and stock level for each variant. Keep the listing hidden until you are ready to sell.",
          },
        ],
      },
      {
        heading: { vi: "Xử lý đơn hàng", en: "Fulfil orders" },
        points: [{
          vi: "Trong mục Đơn hàng, kiểm tra phân loại và số lượng trước khi xác nhận. Đóng gói theo đặc tính sản phẩm và bàn giao cho đơn vị vận chuyển.",
          en: "In Orders, check variants and quantities before confirming. Pack the items appropriately and hand the parcel to the courier.",
        }],
      },
    ],
  },
  "about-us": {
    key: "about-us",
    title: {
      vi: "Về sàn thương mại điện tử HTK",
      en: "About HTK Marketplace",
    },
    subtitle: {
      vi: "Nền tảng thương mại điện tử đa người bán kết nối trực tiếp xưởng thủ công, nhà vườn và người tiêu dùng trên toàn quốc.",
      en: "A multi-seller marketplace connecting workshops, growers, and buyers nationwide.",
    },
    updatedAt: { vi: "Cập nhật hiệu lực: 2026", en: "Effective: 2026" },
    sections: [
      {
        heading: {
          vi: "Sứ mệnh và cam kết vận hành",
          en: "Mission & Marketplace Commitments",
        },
        points: [
          {
            vi: "HTK thẩm định hồ sơ gian hàng trước khi mở bán, minh bạch thông tin nguồn gốc và chính sách bảo vệ quyền lợi người mua.",
            en: "HTK verifies seller applications before activation and maintains transparent product origin and buyer protection policies.",
          },
          {
            vi: "Hỗ trợ đa phương thức thanh toán gồm COD đồng kiểm, chuyển khoản ngân hàng, MoMo và VNPAY kèm đối soát tự động.",
            en: "Supports COD with open-box inspection, bank transfer, MoMo, and VNPAY with automated reconciliation.",
          },
        ],
      },
    ],
  },
  "review-policy": {
    key: "review-policy",
    title: {
      vi: "Chính sách kiểm duyệt sản phẩm & đánh giá",
      en: "Listing & Review Moderation Policy",
    },
    subtitle: {
      vi: "Đảm bảo thông tin sản phẩm trung thực và đánh giá chỉ đến từ người mua đã hoàn tất đơn hàng.",
      en: "Ensuring accurate product listings and verified reviews exclusively from completed purchases.",
    },
    updatedAt: { vi: "Cập nhật hiệu lực: 2026", en: "Effective: 2026" },
    sections: [
      {
        heading: {
          vi: "Thông tin sản phẩm",
          en: "Product listings",
        },
        points: [{
          vi: "Ảnh, thông số và mô tả phải khớp với hàng giao thực tế. Không dùng chứng nhận, xuất xứ hoặc cam kết bảo hành không có căn cứ.",
          en: "Photos, specifications and descriptions must match the items delivered. Do not make unsupported certification, origin or warranty claims.",
        }],
      },
      {
        heading: {
          vi: "Đánh giá và phản hồi",
          en: "Moderation Principles",
        },
        points: [
          {
            vi: "Chỉ tài khoản đã mua và nhận hàng thành công mới được gửi đánh giá sản phẩm kèm phân loại đã mua.",
            en: "Only verified buyers who have purchased and received the product may submit a review.",
          },
          {
            vi: "Nội dung đánh giá, hình ảnh và phản hồi của gian hàng phải tuân thủ chuẩn mực văn minh, không spam hoặc quảng cáo sai sự thật.",
            en: "Reviews, photos, and seller replies must remain respectful and free of spam or misleading claims.",
          },
        ],
      },
    ],
  },
  "cod-support": {
    key: "cod-support",
    title: {
      vi: "Chính sách hỗ trợ COD & đồng kiểm",
      en: "COD & Open-Box Inspection Policy",
    },
    subtitle: {
      vi: "Quyền kiểm tra ngoại quan đơn hàng trước khi thanh toán tiền mặt cho đơn vị vận chuyển.",
      en: "Your right to inspect package exterior and item count before paying cash on delivery.",
    },
    updatedAt: { vi: "Cập nhật hiệu lực: 2026", en: "Effective: 2026" },
    sections: [
      {
        heading: {
          vi: "Khi đặt hàng",
          en: "At checkout",
        },
        points: [{
          vi: "Chọn thanh toán khi nhận hàng (COD) nếu phương thức này xuất hiện ở bước thanh toán. Kiểm tra địa chỉ, số điện thoại và tổng tiền cần trả trước khi đặt đơn.",
          en: "Select cash on delivery (COD) if available at checkout. Check your address, phone number and total before placing the order.",
        }],
      },
      {
        heading: {
          vi: "Quy trình nhận hàng COD",
          en: "COD Delivery Process",
        },
        points: [
          {
            vi: "Người mua kiểm tra niêm phong, đúng mẫu mã và số lượng với sự chứng kiến của bưu tá trước khi thanh toán.",
            en: "Buyers may verify seal integrity, item model, and quantity in the courier's presence before paying.",
          },
          {
            vi: "Nếu đơn hàng giao sai hoặc hư hỏng do vận chuyển, người mua có quyền từ chối nhận hoặc mở khiếu nại ngay trong trang chi tiết đơn hàng.",
            en: "If items are incorrect or damaged in transit, buyers may refuse delivery or open a dispute directly from the order detail page.",
          },
        ],
      },
    ],
  },
  "contact-support": {
    key: "contact-support",
    title: {
      vi: "Liên hệ hỗ trợ khách hàng & đối tác",
      en: "Customer & Partner Support",
    },
    subtitle: {
      vi: "Các kênh tiếp nhận hỗ trợ đơn hàng, thanh toán, vận chuyển và đăng ký gian hàng trên HTK.",
      en: "Support channels for orders, payments, shipping, and seller onboarding on HTK.",
    },
    updatedAt: { vi: "Cập nhật hiệu lực: 2026", en: "Effective: 2026" },
    sections: [
      {
        heading: {
          vi: "Chuẩn bị thông tin trước khi liên hệ",
          en: "Before contacting support",
        },
        points: [{
          vi: "Với đơn hàng, hãy chuẩn bị mã đơn, tên sản phẩm và ảnh chụp vấn đề. Với hồ sơ bán hàng, hãy cung cấp tên gian hàng và trạng thái hồ sơ. Không gửi mật khẩu hoặc mã OTP.",
          en: "For an order, have the order number, item name and photos ready. For a seller application, include the shop name and application status. Never share passwords or one-time codes.",
        }],
      },
      {
        heading: {
          vi: "Kênh hỗ trợ chính thức",
          en: "Official Support Channels",
        },
        points: [
          {
            vi: "Hotline hỗ trợ toàn quốc: 1900 6868 (08:00 – 21:00 hằng ngày).",
            en: "Nationwide hotline: 1900 6868 (08:00 – 21:00 daily).",
          },
          {
            vi: "Trao đổi trực tiếp với gian hàng qua mục Tin nhắn hoặc mở khiếu nại ngay trên từng đơn hàng để Ban Quản trị hỗ trợ xử lý.",
            en: "Message sellers directly via Messages or submit an order dispute for Administrator mediation.",
          },
        ],
      },
    ],
  },
  "terms-of-service": {
    key: "terms-of-service",
    title: {
      vi: "Điều khoản dịch vụ HTK",
      en: "HTK Terms of Service",
    },
    subtitle: {
      vi: "Quyền và nghĩa vụ của người dùng khi đăng ký tài khoản và giao dịch trên nền tảng HTK.",
      en: "User rights and responsibilities when registering and transacting on HTK.",
    },
    updatedAt: { vi: "Cập nhật hiệu lực: 2026", en: "Effective: 2026" },
    sections: [
      {
        heading: {
          vi: "Tài khoản và giao dịch",
          en: "Accounts & Transactions",
        },
        points: [
          {
            vi: "Người dùng chịu trách nhiệm bảo mật thông tin đăng nhập, mã OTP và tính chính xác của địa chỉ nhận hàng.",
            en: "Users are responsible for safeguarding login credentials, OTP codes, and accurate delivery details.",
          },
          {
            vi: "Tài khoản quản trị và người mua/người bán được tách bạch nhiệm vụ để đảm bảo minh bạch vận hành sàn.",
            en: "Administrator and shopping/selling roles are strictly separated to maintain marketplace governance.",
          },
        ],
      },
    ],
  },
  "privacy-policy": {
    key: "privacy-policy",
    title: {
      vi: "Chính sách quyền riêng tư HTK",
      en: "HTK Privacy Policy",
    },
    subtitle: {
      vi: "Cách HTK thu thập, sử dụng và bảo vệ dữ liệu cá nhân của người dùng.",
      en: "How HTK collects, uses, and protects your personal information.",
    },
    updatedAt: { vi: "Cập nhật hiệu lực: 2026", en: "Effective: 2026" },
    sections: [
      {
        heading: {
          vi: "Bảo vệ dữ liệu cá nhân",
          en: "Personal Data Protection",
        },
        points: [
          {
            vi: "Thông tin liên hệ và địa chỉ giao hàng chỉ phục vụ xác thực tài khoản, xử lý đơn hàng, vận chuyển và hỗ trợ sau bán.",
            en: "Contact and shipping details are used solely for account verification, order fulfillment, delivery, and after-sales support.",
          },
          {
            vi: "Người dùng có thể quản lý tùy chọn cá nhân hóa gợi ý sản phẩm bất kỳ lúc nào tại mục Tài khoản → Quyền riêng tư.",
            en: "You can opt in or out of personalized recommendations anytime in Account → Privacy settings.",
          },
        ],
      },
    ],
  },
};

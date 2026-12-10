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

import { AccountDashboardView } from "@/features/account/account-dashboard-view";
import "@/styles/account-dashboard.css";

export const metadata = {
  title: "Quyền riêng tư & Cá nhân hóa - HTK E-Commerce",
  description: "Quản lý quyền riêng tư và gợi ý cá nhân hóa tại HTK.",
};

export default function AccountPrivacyPage() {
  return <AccountDashboardView initialSidebarTab="privacy" />;
}


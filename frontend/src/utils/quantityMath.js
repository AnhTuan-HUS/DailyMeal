/**
 * @file utils/quantityMath.js
 * @description Bộ quy đổi đơn vị, cộng dồn khối lượng và trừ định lượng tủ lạnh dùng chung
 * cho Đi chợ (`ShoppingContext`) và Lên thực đơn (`PlanPage`).
 * Hỗ trợ đầy đủ quy đổi chuẩn `kg ↔ g`, `l / lít ↔ ml` và cộng/trừ cùng đơn vị rời (`quả`, `củ`, `bó`...).
 */

/** Làm tròn tối đa 2 chữ số thập phân để tránh sai số dấu phẩy động (VD: `0.1 + 0.2 = 0.30000000000000004`). */
export function roundQty(val) {
  const num = Number(val)
  if (!Number.isFinite(num)) return 0
  return Math.round(num * 100) / 100
}

/**
 * Chuẩn hóa chuỗi đơn vị thành thông tin hệ đo lường `{ family, factor, baseUnit, rawUnit }`.
 * - Hệ khối lượng (`mass`): `g`/`gr`/`gram`/`gam` (×1), `kg`/`kilogram`/`ký`/`cân` (×1000) -> đơn vị gốc `g`.
 * - Hệ thể tích (`volume`): `ml`/`cc` (×1), `l`/`lít`/`lit`/`liter` (×1000) -> đơn vị gốc `ml`.
 * - Đơn vị rời khác (`quả`, `củ`, `bìa`...): `family` là chính tên đơn vị viết thường (×1).
 *
 * @param {string} rawUnit
 * @returns {{ family: string, factor: number, baseUnit: string, rawUnit: string, normUnit: string }}
 */
export function getUnitMeta(rawUnit) {
  const cleaned = String(rawUnit || 'g').trim() || 'g'
  const norm = cleaned.toLowerCase()

  if (norm === 'g' || norm === 'gr' || norm === 'gram' || norm === 'gam') {
    return { family: 'mass', factor: 1, baseUnit: 'g', rawUnit: 'g', normUnit: 'g' }
  }
  if (norm === 'kg' || norm === 'kilogram' || norm === 'ký' || norm === 'cân') {
    return { family: 'mass', factor: 1000, baseUnit: 'g', rawUnit: cleaned, normUnit: 'kg' }
  }
  if (norm === 'ml' || norm === 'cc') {
    return { family: 'volume', factor: 1, baseUnit: 'ml', rawUnit: 'ml', normUnit: 'ml' }
  }
  if (norm === 'l' || norm === 'lít' || norm === 'lit' || norm === 'liter') {
    return { family: 'volume', factor: 1000, baseUnit: 'ml', rawUnit: cleaned, normUnit: 'l' }
  }
  return { family: `unit:${norm}`, factor: 1, baseUnit: cleaned, rawUnit: cleaned, normUnit: norm }
}

/** Kiểm tra hai đơn vị có cùng hệ quy đổi hay không (`g ↔ kg`, `ml ↔ lít`, hoặc cùng đơn vị rời). */
export function canCombineUnits(unitA, unitB) {
  return getUnitMeta(unitA).family === getUnitMeta(unitB).family
}

/**
 * Cộng dồn hai định lượng cùng hệ đơn vị.
 * Khi trộn `kg` với `g` hoặc `lít` với `ml`, chuẩn hóa về đơn vị gốc (`g` / `ml`) để khớp DB PostgreSQL.
 *
 * @param {number} qtyA
 * @param {string} unitA
 * @param {number} qtyB
 * @param {string} unitB
 * @returns {{ quantity: number, unit: string } | null}
 */
export function addQuantities(qtyA, unitA, qtyB, unitB) {
  const a = Number(qtyA)
  const b = Number(qtyB)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null

  const metaA = getUnitMeta(unitA)
  const metaB = getUnitMeta(unitB)
  if (metaA.family !== metaB.family) return null

  const totalBase = roundQty(a * metaA.factor + b * metaB.factor)
  // Nếu cả hai cùng đang dùng kg (hoặc cùng dùng l/lít) -> giữ nguyên đơn vị lớn cho dễ đọc
  if (metaA.factor === 1000 && metaB.factor === 1000) {
    return { quantity: roundQty(totalBase / 1000), unit: metaA.rawUnit }
  }
  return { quantity: totalBase, unit: metaA.baseUnit }
}

/**
 * Trừ định lượng đang có trong Tủ lạnh khỏi định lượng cần mua.
 * Ví dụ: cần `500 g` − tủ lạnh có `200 g` = còn cần mua `300 g`;
 *        cần `0.5 kg` − tủ lạnh có `200 g` = còn cần mua `300 g`;
 *        cần `500 g` − tủ lạnh có `600 g` = `0 g` (`coveredFully: true`).
 *
 * @param {number} neededQty - Định lượng cần cho thực đơn.
 * @param {string} neededUnit - Đơn vị cần mua.
 * @param {number} fridgeQty - Định lượng hiện có trong tủ lạnh.
 * @param {string} fridgeUnit - Đơn vị trong tủ lạnh.
 * @returns {{
 *   compatible: boolean,
 *   remainingQty: number,
 *   unit: string,
 *   remainingFridgeQty: number,
 *   fridgeUnit: string,
 *   coveredFully: boolean,
 *   reduced: boolean,
 * }}
 */
export function subtractFridgeQuantity(neededQty, neededUnit, fridgeQty, fridgeUnit) {
  const need = Number(neededQty)
  const avail = Number(fridgeQty)
  if (!Number.isFinite(need) || need <= 0) {
    return {
      compatible: true,
      remainingQty: 0,
      unit: neededUnit || 'g',
      remainingFridgeQty: Number.isFinite(avail) ? Math.max(0, avail) : 0,
      fridgeUnit: fridgeUnit || neededUnit || 'g',
      coveredFully: true,
      reduced: false,
    }
  }
  if (!Number.isFinite(avail) || avail <= 0) {
    return {
      compatible: true,
      remainingQty: roundQty(need),
      unit: neededUnit || 'g',
      remainingFridgeQty: 0,
      fridgeUnit: fridgeUnit || neededUnit || 'g',
      coveredFully: false,
      reduced: false,
    }
  }

  const metaNeed = getUnitMeta(neededUnit)
  const metaAvail = getUnitMeta(fridgeUnit)
  if (metaNeed.family !== metaAvail.family) {
    return {
      compatible: false,
      remainingQty: roundQty(need),
      unit: metaNeed.rawUnit,
      remainingFridgeQty: roundQty(avail),
      fridgeUnit: metaAvail.rawUnit,
      coveredFully: false,
      reduced: false,
    }
  }

  const needBase = need * metaNeed.factor
  const availBase = avail * metaAvail.factor

  if (availBase >= needBase - 0.005) {
    const leftoverBase = Math.max(0, availBase - needBase)
    return {
      compatible: true,
      remainingQty: 0,
      unit: metaNeed.baseUnit,
      remainingFridgeQty: roundQty(leftoverBase / metaAvail.factor),
      fridgeUnit: metaAvail.rawUnit,
      coveredFully: true,
      reduced: true,
    }
  }

  const remainingBase = roundQty(needBase - availBase)
  // Nếu cả hai cùng đang tính bằng kg / lít và phần còn lại >= 1 -> giữ kg / lít; ngược lại quy về g / ml cho rõ ràng
  const keepLargeUnit = metaNeed.factor === 1000 && metaAvail.factor === 1000 && remainingBase >= 1000
  return {
    compatible: true,
    remainingQty: keepLargeUnit ? roundQty(remainingBase / 1000) : remainingBase,
    unit: keepLargeUnit ? metaNeed.rawUnit : metaNeed.baseUnit,
    remainingFridgeQty: 0,
    fridgeUnit: metaAvail.rawUnit,
    coveredFully: false,
    reduced: true,
  }
}

/**
 * @file components/chat/ChatMarkdown.jsx
 * @description Bộ hiển thị Markdown gọn và an toàn cho tin nhắn Trợ lý Bếp DailyMeal.
 * Phân tích trực tiếp sang phần tử React (`strong`, `em`, `code`, `ul`, `ol`, `p`)
 * mà không sử dụng `dangerouslySetInnerHTML`, tránh hoàn toàn rủi ro XSS.
 */
import { Fragment } from 'react'

/**
 * Tách định dạng nội dòng (`**đậm**`, `*nghiêng*`, `` `code` ``) thành danh sách node React.
 *
 * @param {string} line - Chuỗi văn bản một dòng.
 * @param {string} keyPrefix - Tiền tố key ổn định cho React.
 * @returns {Array<import('react').ReactNode>}
 */
function renderInlineMarkdown(line, keyPrefix) {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g
  const parts = String(line || '').split(tokenRegex)

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-i-${idx}`
    if (!part) return null
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={key}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={key} className="dmc-md-code">{part.slice(1, -1)}</code>
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={key}>{part.slice(1, -1)}</em>
    }
    return <Fragment key={key}>{part}</Fragment>
  })
}

/**
 * Chuyển văn bản Markdown từ Gemini/Trợ lý Bếp thành các khối đoạn văn, tiêu đề và danh sách rõ ràng.
 *
 * @param {{ text?: string }} props
 * @returns {JSX.Element | null}
 */
export default function ChatMarkdown({ text }) {
  const raw = String(text || '').replace(/\r\n/g, '\n').trim()
  if (!raw) return null

  const lines = raw.split('\n')
  const blocks = []
  let idx = 0

  while (idx < lines.length) {
    const trimmed = lines[idx].trim()
    if (!trimmed) {
      idx += 1
      continue
    }

    // Tiêu đề Markdown (# / ## / ###)
    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/)
    if (headingMatch) {
      blocks.push({ type: 'heading', content: headingMatch[1] })
      idx += 1
      continue
    }

    // Danh sách gạch đầu dòng (- , * , • )
    if (/^[-*•]\s+/.test(trimmed)) {
      const items = []
      while (idx < lines.length && /^[-*•]\s+/.test(lines[idx].trim())) {
        items.push(lines[idx].trim().replace(/^[-*•]\s+/, ''))
        idx += 1
      }
      blocks.push({ type: 'ul', items })
      continue
    }

    // Danh sách đánh số (1. , 2. , 3. ) — giữ nguyên số thứ tự gốc từ nội dung trả lời để không bị reset về 1. sau danh sách con
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items = []
      while (idx < lines.length && /^\d+[.)]\s+/.test(lines[idx].trim())) {
        const numMatch = lines[idx].trim().match(/^(\d+)[.)]\s+(.+)$/)
        if (numMatch) {
          items.push({ num: Number(numMatch[1]), text: numMatch[2] })
        }
        idx += 1
      }
      if (items.length > 0) {
        blocks.push({ type: 'ol', start: items[0].num, items })
      }
      continue
    }

    // Gom các dòng liên tiếp thành một đoạn văn
    const paraLines = []
    while (
      idx < lines.length &&
      lines[idx].trim() &&
      !/^#{1,4}\s+/.test(lines[idx].trim()) &&
      !/^[-*•]\s+/.test(lines[idx].trim()) &&
      !/^\d+[.)]\s+/.test(lines[idx].trim())
    ) {
      paraLines.push(lines[idx].trim())
      idx += 1
    }
    blocks.push({ type: 'p', lines: paraLines })
  }

  return (
    <div className="dmc-md">
      {blocks.map((block, bIdx) => {
        const key = `md-${bIdx}`
        if (block.type === 'heading') {
          return (
            <p key={key} className="dmc-md-heading">
              {renderInlineMarkdown(block.content, key)}
            </p>
          )
        }
        if (block.type === 'ul') {
          return (
            <ul key={key} className="dmc-md-list">
              {block.items.map((item, iIdx) => (
                <li key={`${key}-li-${iIdx}`}>{renderInlineMarkdown(item, `${key}-li-${iIdx}`)}</li>
              ))}
            </ul>
          )
        }
        if (block.type === 'ol') {
          return (
            <ol key={key} start={block.start} className="dmc-md-list is-ordered">
              {block.items.map((item, iIdx) => (
                <li key={`${key}-oli-${iIdx}`} value={item.num}>
                  {renderInlineMarkdown(item.text, `${key}-oli-${iIdx}`)}
                </li>
              ))}
            </ol>
          )
        }
        return (
          <p key={key} className="dmc-md-p">
            {block.lines.map((line, lIdx) => (
              <Fragment key={`${key}-l-${lIdx}`}>
                {lIdx > 0 && <br />}
                {renderInlineMarkdown(line, `${key}-l-${lIdx}`)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}

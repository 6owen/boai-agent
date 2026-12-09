/*
 * [INPUT]: Shared table implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import * as T from '@boai/ui/table'
export default function Example() {
  return (
    <div className="example-stack">
      <T.Table>
        <T.TableCaption>本地示例数据</T.TableCaption>
        <T.TableHeader>
          <T.TableRow>
            <T.TableHead>项目</T.TableHead>
            <T.TableHead>状态</T.TableHead>
          </T.TableRow>
        </T.TableHeader>
        <T.TableBody>
          {['文档', '组件', '主题'].map((item) => (
            <T.TableRow key={item}>
              <T.TableCell>{item}</T.TableCell>
              <T.TableCell>进行中</T.TableCell>
            </T.TableRow>
          ))}
        </T.TableBody>
      </T.Table>
    </div>
  )
}

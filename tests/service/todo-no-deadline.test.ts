import { expect, it } from "vitest";
import { Todo } from "@/types";
import { rowToTodo } from "@/repo/todos";
const sample = { id: "a", 제목: "합성 할 일", contractRef: "2026-12-01|합성", slot: 4, 예정일자: "", showOnCalendar: false };
it("일정 미정은 계약 진행건의 할 일에만 허용하고 실제 날짜를 복구할 수 있다", () => {
  const task = Todo.parse(sample);
  expect(task.예정일자).toBe("");
  expect(Todo.parse({...task, 완료여부: true, result: "완료"}).완료여부).toBe(true);
  for (const invalid of [{showOnCalendar:true},{slot:null},{contractRef:" "},{type:"일반"},
    {기록종류:"history"},{예정시각:"09:00"},{종료시각:"11:00"},{예정일자:"oops"}]) {
    expect(Todo.safeParse({...sample,...invalid}).success).toBe(false);
  }
  expect(Todo.parse({...task, 예정일자:"2026-12-22", showOnCalendar:true}).예정일자).toBe("2026-12-22");
});
it("시트의 빈 날짜는 그대로 읽되 깨진 날짜는 미정으로 바꾸지 않는다", () => {
  const row=["a",sample.contractRef,"기관","합성","기타",sample.제목,"","","","",false,false,"","","","todo",4];
  expect(rowToTodo(row)).toMatchObject(sample);
  row[6]="bad date";
  expect(rowToTodo(row)).toBeNull();
});

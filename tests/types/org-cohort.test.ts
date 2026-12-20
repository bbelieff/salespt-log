/**
 * 상시형 조직 라벨(ADR-0044) — 「이름(조직)」 판별·브랜드·카테고리·클레임·DB 정본 판정.
 */
import { describe, expect, it } from "vitest";
import {
  brandForCohort, cohortCategory, isOrgCohortLabel, normalizeOrgName, orgCohortLabel, orgNameFromLabel, orgNameProblem,
} from "@/types";
import { isClaimableCohort } from "@/service/cohort-token";
import { isDbReadPilot } from "@/service/daily-source";

describe("조직 라벨", () => {
  it("이름(조직) 만 조직으로 본다 — 숫자·아레나·관리·빈 접미는 아님", () => {
    expect(orgCohortLabel("  한빛   영업 ")).toBe("한빛 영업(조직)");
    expect(isOrgCohortLabel("한빛영업(조직)")).toBe(true);
    expect(isOrgCohortLabel("한빛영업(조직)기")).toBe(true); // 공용 「기」 붙이기에도 그대로
    for (const l of ["15", "15기", "A2-8기", "관리", "T", "(조직)", "", null, undefined]) expect(isOrgCohortLabel(l)).toBe(false);
    expect(orgNameFromLabel("한빛영업(조직)")).toBe("한빛영업");
    expect(orgNameFromLabel("15")).toBe("");
  });

  it("「기」 로 끝나는 조직 이름도 공용 정규화에 잘리지 않는다", () => {
    const label = orgCohortLabel("한빛전기");
    expect(label.replace(/기\s*$/, "").trim()).toBe(label);
    expect(orgNameFromLabel(label)).toBe("한빛전기");
  });

  it("조직 이름 검사 — 2~20자, 기호로 시작하거나 괄호는 안 됨", () => {
    expect(orgNameProblem("한빛영업")).toBeNull();
    expect(orgNameProblem("A&B 컨설팅")).toBeNull();
    expect(orgNameProblem("가")).not.toBeNull();
    expect(orgNameProblem("가".repeat(21))).not.toBeNull();
    expect(orgNameProblem("한빛(본사)")).not.toBeNull();
    expect(orgNameProblem("-한빛")).not.toBeNull();
    expect(normalizeOrgName(undefined)).toBe("");
  });

  it("브랜드·카테고리·클레임·DB 정본", () => {
    expect(brandForCohort("한빛영업(조직)")).toBe("gyeongyeong");
    expect(brandForCohort("14")).toBe("salespt");
    expect(brandForCohort("")).toBe("salespt");
    expect(cohortCategory("한빛영업(조직)")).toBe("조직");
    expect(cohortCategory("14")).toBe("수강생");
    // 조직은 이름으로 연결하지 않는다 — 사람마다 한 번 쓰는 링크(/join)만(ADR-0046).
    expect(isClaimableCohort("한빛영업(조직)")).toBe(false);
    expect(isClaimableCohort("한빛영업")).toBe(false);
    expect(isDbReadPilot("한빛영업(조직)")).toBe(true);
  });
});

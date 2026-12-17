"use client";
/**
 * /work-tools 본문 — 업무도구 8개를 묶음(미팅 전 준비 · 계약 후 실무 · 배우고 묻기)별로, 입체 아이콘 + 한 줄 설명.
 * 카드 전체가 링크다: 앱 안 도구는 같은 탭, 매뉴얼·카페·드라이브는 새 탭(↗). 드라이브가 연결 전이면 「연결 필요」로 연결 화면에 보낸다.
 * PC 3열 카드, 폰은 한 줄짜리 목록(work-tools.css). belie 2026-12-03 기획 승인.
 */
import Link from "next/link";
import type { Route } from "next";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { DRIVE_CONNECT_HREF, feedbackDriveUrl, workToolGroupsFor, type WorkTool, type WorkToolGroupId } from "@/config/work-tools";
import { useMe } from "@/query/me-hook";
import WorkToolIcon from "./WorkToolIcon";
import "./work-tools.css";
import { isOrgCohortLabel } from "@/types";

function ToolCard({ tool, group, driveUrl }: { tool: WorkTool; group: WorkToolGroupId; driveUrl: string }) {
  const needsDrive = tool.kind === "drive" && !driveUrl;
  const external = tool.kind === "external" || (tool.kind === "drive" && !!driveUrl);
  const href = tool.kind === "drive" ? driveUrl || DRIVE_CONNECT_HREF : tool.href;
  const body = <>
    <WorkToolIcon id={tool.id} group={group} />
    <span className="wt-text">
      <strong>{tool.label}{needsDrive && <span className="wt-warn">연결 필요</span>}</strong>
      <span>{tool.description}</span>
    </span>
    <span className="wt-go" aria-hidden="true">
      <span className="wt-go-label">{external ? "새 탭" : "열기"}</span>
      {external ? <ArrowUpRight size={16} /> : <ChevronRight size={16} />}
    </span>
  </>;
  return external
    ? <a className="wt-card" href={href} target="_blank" rel="noopener noreferrer" aria-label={`${tool.label} (새 탭에서 열림)`} data-tool={tool.id}>{body}</a>
    : <Link className="wt-card" href={href as Route} aria-label={needsDrive ? `${tool.label} — 연결 필요` : tool.label} data-tool={tool.id}>{body}</Link>;
}

export default function WorkToolsDirectory() {
  const me = useMe();
  const driveUrl = feedbackDriveUrl(me.data?.feedbackFolderId, me.data?.driveLinkStatus ?? undefined);
  return <div className="wt-dir">
    {workToolGroupsFor(isOrgCohortLabel(me.data?.cohort ?? "")).map(group => <section key={group.id} aria-labelledby={`wt-${group.id}`}>
      <h2 id={`wt-${group.id}`}><span className="wt-chip" data-group={group.id}>{group.label}</span></h2>
      <ul className="wt-grid">
        {group.tools.map(tool => <li key={tool.id}><ToolCard tool={tool} group={group.id} driveUrl={driveUrl} /></li>)}
      </ul>
    </section>)}
  </div>;
}

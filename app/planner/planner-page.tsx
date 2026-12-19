import { BarChart3, CalendarDays, Filter, Pencil, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "./status-badge";
import type { ContentItem } from "./types";

type PlannerPageProps = {
  items: ContentItem[];
  monthFilter: string;
  monthOptions: string[];
  filter: string;
  canEdit: boolean;
  syncing: boolean;
  onMonthFilterChange: (value: string) => void;
  onFilterChange: (value: string) => void;
  onAddContent: () => void;
  onRefresh: () => void;
  onViewPerformance: (item: ContentItem) => void;
  onEdit: (item: ContentItem) => void;
};

export default function PlannerPage({
  items,
  monthFilter,
  monthOptions,
  filter,
  canEdit,
  syncing,
  onMonthFilterChange,
  onFilterChange,
  onAddContent,
  onRefresh,
  onViewPerformance,
  onEdit,
}: PlannerPageProps) {
  return (
    <section className="panel planner-table-panel">
      <div className="planner-table-toolbar">
        <div>
          <span className="eyebrow">Planner view</span>
          <h2>{items.length} content items</h2>
          <p>Search, filter, and edit content for the selected month.</p>
        </div>
        <div className="planner-toolbar-actions">
          {canEdit && (
            <Button className="primary-create-button" onClick={onAddContent}>
              <Plus /> Add content
            </Button>
          )}
          <div className="planner-filters">
            <label className="month-filter">
              <span>Month</span>
              <Select value={monthFilter} onValueChange={onMonthFilterChange}>
                <SelectTrigger>
                  <CalendarDays />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="planner-month-menu">
                  <SelectItem value="All months">All months</SelectItem>
                  <SelectItem value="Not assigned">Not assigned</SelectItem>
                  {monthOptions.map((month) => (
                    <SelectItem key={month} value={month}>
                      {month}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <div className="panel-actions">
              <div className="filter-tabs">
                {["Waiting", "Posted", "No-Asset"].map((value) => (
                  <button key={value} className={filter === value ? "active" : ""} onClick={() => onFilterChange(value)}>
                    {value}
                  </button>
                ))}
              </div>
              <Button variant="outline" size="sm" onClick={onRefresh} disabled={syncing}>
                <RefreshCw className={syncing ? "spin" : ""} /> Refresh
              </Button>
            </div>
          </div>
        </div>
      </div>
      <Table className="planner-table stack-table">
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Topic / campaign</TableHead>
            <TableHead>Project</TableHead>
            <TableHead>Platform</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="text-center">Performance</TableHead>
            <TableHead className="w-12"><span className="sr-only">Edit</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.row}>
              <TableCell data-label="Date" className="font-medium">{item.date}</TableCell>
              <TableCell data-label="Status"><StatusBadge status={item.status} /></TableCell>
              <TableCell data-label="Topic" className="topic-cell">
                <strong>{item.topic}</strong>
                {item.note && <small>{item.note}</small>}
              </TableCell>
              <TableCell data-label="Project">{item.project}</TableCell>
              <TableCell data-label="Platform">{item.platform}</TableCell>
              <TableCell data-label="Type">{item.type}</TableCell>
              <TableCell data-label="Performance" className="text-center">
                <Button
                  variant="ghost"
                  size="icon"
                  className={`performance-button ${item.facebookPostLink || item.instagramPostLink ? "linked" : "unlinked"}`}
                  onClick={() => onViewPerformance(item)}
                  aria-label={`View performance for ${item.topic}`}
                  title="View performance"
                >
                  <BarChart3 />
                </Button>
              </TableCell>
              <TableCell>
                <Button variant="ghost" size="icon" onClick={() => onEdit(item)} aria-label={`Edit ${item.topic}`}>
                  <Pencil />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!items.length && (
        <div className="empty-state">
          <Filter />
          <strong>No matching content</strong>
          <span>Try another month or status.</span>
        </div>
      )}
    </section>
  );
}

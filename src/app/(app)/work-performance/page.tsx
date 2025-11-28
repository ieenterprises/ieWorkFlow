
"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { useSettings } from "@/hooks/use-settings";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Treemap,
} from "recharts";
import { getColumns, type CompletedTaskRow } from "./columns";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff8042', '#0088FE', '#00C49F', '#FFBB28', '#FF8042'];


const CustomTreemapContent = (props: any) => {
  const { root, depth, x, y, width, height, index, payload, rank, name } = props;

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        style={{
          fill: COLORS[index % COLORS.length],
          stroke: '#fff',
          strokeWidth: 2 / (depth + 1e-10),
          strokeOpacity: 1 / (depth + 1e-10),
        }}
      />
        <foreignObject x={x + 4} y={y + 4} width={width - 8} height={height - 8} className="overflow-hidden">
            <div className="text-white text-xs whitespace-pre-wrap">
                <p className="font-bold">{name}</p>
                {payload && <p>Count: {payload.value}</p>}
            </div>
        </foreignObject>
    </g>
  );
};


export default function WorkPerformancePage() {
  const { tasks, users } = useSettings();
  const [selectedUserId, setSelectedUserId] = useState<string>('all');

  const performanceData = useMemo(() => {
    if (!tasks.length || !users.length) return { kpis: {}, chartData: [], completedTasks: [], pieData: [], treemapData: [] };

    const filteredTasks = selectedUserId === 'all'
      ? tasks
      : tasks.filter(task => task.assignedToIds.includes(selectedUserId));

    let totalCompleted = 0;
    let totalCompletionTime = 0;
    let onTimeCount = 0;
    let lateCount = 0;
    const completedTasks: CompletedTaskRow[] = [];
    const taskFrequency: Record<string, number> = {};

    const userStats: Record<
      string,
      { completed: number; totalTime: number; count: number }
    > = {};

    users.forEach(user => {
        userStats[user.id] = { completed: 0, totalTime: 0, count: 0 };
    });
    
    const relevantTasks = selectedUserId === 'all' ? tasks : filteredTasks;

    relevantTasks.forEach((task) => {
      if (task.status === "Completed" && task.startedAt && task.completedAt) {
        if (selectedUserId !== 'all' && !task.assignedToIds.includes(selectedUserId)) {
          return;
        }
        
        taskFrequency[task.description] = (taskFrequency[task.description] || 0) + 1;

        totalCompleted++;
        const startTime = new Date(task.startedAt).getTime();
        const completionTime = new Date(task.completedAt).getTime();
        const timeTaken = completionTime - startTime;
        totalCompletionTime += timeTaken;

        if (new Date(task.completedAt) <= new Date(task.dueDate)) {
          onTimeCount++;
        } else {
          lateCount++;
        }
        
        const completedByUsers = task.assignedToIds.map(id => users.find(u => u.id === id)).filter(Boolean) as any[];
        
        const isSelectedUserInTask = selectedUserId === 'all' || task.assignedToIds.includes(selectedUserId);

        if(isSelectedUserInTask) {
             completedTasks.push({
                ...task,
                completedBy: completedByUsers.map(u => u.name).join(', '),
                timeToComplete: timeTaken,
            });
        }
       
        completedByUsers.forEach(user => {
             if (userStats[user.id]) {
                userStats[user.id].completed++;
                userStats[user.id].totalTime += timeTaken;
                userStats[user.id].count++;
            }
        });
      }
    });

    const kpis = {
      totalCompleted,
      avgCompletionTime:
        totalCompleted > 0 ? totalCompletionTime / totalCompleted : 0,
      onTimeRate: totalCompleted > 0 ? (onTimeCount / totalCompleted) * 100 : 0,
      totalOverdue: filteredTasks.filter(
        (t) => t.status !== "Completed" && new Date(t.dueDate) < new Date()
      ).length,
    };
    
    const chartUsers = selectedUserId === 'all' ? users : users.filter(u => u.id === selectedUserId);

    const chartData = chartUsers.map(user => ({
        name: user.name,
        'Tasks Completed': userStats[user.id]?.completed || 0,
        'Avg Time (mins)': userStats[user.id]?.count > 0 ? (userStats[user.id].totalTime / userStats[user.id].count / 60000) : 0,
    })).filter(u => u['Tasks Completed'] > 0);

    const pieData = [
        { name: 'On-Time', value: onTimeCount, fill: 'hsl(var(--chart-1))' },
        { name: 'Late', value: lateCount, fill: 'hsl(var(--destructive))' },
    ];
    
    const treemapData = Object.entries(taskFrequency).map(([name, value]) => ({
        name,
        value,
    }));

    return { kpis, chartData, pieData, treemapData, completedTasks: completedTasks.sort((a,b) => new Date(b.completedAt!).getTime() - new Date(a.completedAt!).getTime()) };
  }, [tasks, users, selectedUserId]);

  const formatAvgTime = (ms: number) => {
    if (ms === 0) return "0m";
    const minutes = Math.floor(ms / 60000);
    const seconds = ((ms % 60000) / 1000).toFixed(0);
    return `${minutes}m ${seconds}s`;
  };
  
  const columns = useMemo(() => getColumns(), []);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Work Performance Dashboard"
        description="An overview of your team's task completion and efficiency."
      >
        <Select value={selectedUserId} onValueChange={setSelectedUserId}>
            <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Select Employee" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All Employees</SelectItem>
                {users.map(user => (
                    <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>
                ))}
            </SelectContent>
        </Select>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              Total Tasks Completed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{performanceData.kpis.totalCompleted || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              Avg. Completion Time
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatAvgTime(performanceData.kpis.avgCompletionTime || 0)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              On-Time Completion Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {(performanceData.kpis.onTimeRate || 0).toFixed(1)}%
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              Total Tasks Overdue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              {performanceData.kpis.totalOverdue || 0}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Team Performance Overview</CardTitle>
            <CardDescription>
                Comparison of tasks completed and average time per user.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={performanceData.chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis yAxisId="left" orientation="left" stroke="hsl(var(--primary))" label={{ value: 'Tasks Completed', angle: -90, position: 'insideLeft' }} />
                <YAxis yAxisId="right" orientation="right" stroke="hsl(var(--accent))" label={{ value: 'Avg Time (mins)', angle: -90, position: 'insideRight' }} />
                <Tooltip
                    contentStyle={{ backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))' }}
                    formatter={(value, name) => name === 'Avg Time (mins)' ? `${Number(value).toFixed(2)} mins` : value}
                />
                <Legend />
                <Bar yAxisId="left" dataKey="Tasks Completed" fill="hsl(var(--chart-1))" />
                <Bar yAxisId="right" dataKey="Avg Time (mins)" fill="hsl(var(--chart-2))" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <Card>
                <CardHeader>
                    <CardTitle>On-Time vs. Late</CardTitle>
                    <CardDescription>Proportion of completed tasks that were on-time.</CardDescription>
                </CardHeader>
                <CardContent>
                    <ChartContainer config={{}} className="h-[350px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                                <Pie
                                    data={performanceData.pieData}
                                    dataKey="value"
                                    nameKey="name"
                                    cx="50%"
                                    cy="50%"
                                    outerRadius={120}
                                    innerRadius={80}
                                    labelLine={false}
                                >
                                    {performanceData.pieData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.fill} />
                                    ))}
                                </Pie>
                                <Legend content={({ payload }) => (
                                    <div className="flex justify-center gap-4 mt-4">
                                    {payload?.map((entry, index) => (
                                        <div key={`item-${index}`} className="flex items-center gap-2 text-sm">
                                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                                        <span>{entry.value} ({entry.payload.value})</span>
                                        </div>
                                    ))}
                                    </div>
                                )} />
                            </PieChart>
                        </ResponsiveContainer>
                    </ChartContainer>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Task Frequency</CardTitle>
                    <CardDescription>Most frequently performed tasks.</CardDescription>
                </CardHeader>
                <CardContent>
                    <ResponsiveContainer width="100%" height={350}>
                        <Treemap
                            data={performanceData.treemapData}
                            dataKey="value"
                            stroke="#fff"
                            fill="#8884d8"
                            content={<CustomTreemapContent />}
                        >
                          <Tooltip formatter={(value, name) => [`${value} completions`, `Task: ${name}`]}/>
                        </Treemap>
                    </ResponsiveContainer>
                </CardContent>
            </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>A log of the most recently completed tasks.</CardDescription>
        </CardHeader>
        <CardContent>
            <DataTable columns={columns} data={performanceData.completedTasks}>
                <DataTableToolbar filterColumn="description" />
            </DataTable>
        </CardContent>
      </Card>
    </div>
  );
}

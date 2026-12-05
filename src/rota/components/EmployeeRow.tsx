import { memo } from 'react';
import { EmployeeCell } from './EmployeeCell';
import type { RotaAssignment, RotaEmployee, RotaShiftType, RotaAssignPayload } from '../types/rota';

export interface EmployeeRowProps {
  employee: RotaEmployee;
  weekDates: Date[];
  assignments: RotaAssignment[];
  shiftTypes?: RotaShiftType[];
  readOnly?: boolean;
  onAssign: (employeeId: number, date: Date, payload: RotaAssignPayload) => void;
  onRemove: (assignmentId: number) => void;
  onEdit: (assignment: RotaAssignment | null, empId: number, d: Date) => void;
}

export const EmployeeRow = memo(function EmployeeRow({
  employee,
  weekDates,
  assignments,
  shiftTypes = [],
  readOnly = false,
  onAssign,
  onRemove,
  onEdit,
}: EmployeeRowProps) {
  return (
    <tr className="print:break-inside-avoid">
      <td className="sticky left-0 z-10 px-4 py-2 border-r bg-background font-medium text-sm shadow-[inset_-1px_0_0_hsl(var(--border))] print:static print:shadow-none print:bg-muted/30">
        {employee.name}
      </td>
      {weekDates.map((date) => (
        <EmployeeCell
          key={date.toISOString()}
          employee={employee}
          date={date}
          assignments={assignments}
          shiftTypes={shiftTypes}
          readOnly={readOnly}
          onAssign={onAssign}
          onRemove={onRemove}
          onEdit={onEdit}
        />
      ))}
    </tr>
  );
});

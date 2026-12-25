import { SelectItem } from "@/components/ui/select";

export function RelationshipTypeOptions(): React.ReactElement {
  return (
    <>
      <SelectItem value="ONE_TO_ONE">One to one (1:1)</SelectItem>
      <SelectItem value="ONE_TO_MANY">One to many (1:N)</SelectItem>
      <SelectItem value="MANY_TO_MANY">Many to many (M:N)</SelectItem>
    </>
  );
}

export function OnDeleteOptions(): React.ReactElement {
  return (
    <>
      <SelectItem value="CASCADE">Cascade: delete the children too</SelectItem>
      <SelectItem value="SET_NULL">Set null: keep children, clear the key</SelectItem>
      <SelectItem value="RESTRICT">Restrict: block the delete</SelectItem>
      <SelectItem value="NO_ACTION">No action: let the database decide</SelectItem>
    </>
  );
}

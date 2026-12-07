export function calculateWeightedProgress(items) {
  const valid = (Array.isArray(items) ? items : []).filter((item) =>
    Number.isFinite(Number(item?.weight)) && Number(item.weight) > 0 && Number.isFinite(Number(item?.completionPercentage)));
  const totalWeight = valid.reduce((sum, item) => sum + Number(item.weight), 0);
  if (!totalWeight) return 0;
  const weighted = valid.reduce((sum, item) => sum + Number(item.weight) * Math.max(0, Math.min(100, Number(item.completionPercentage))), 0);
  return Math.round((weighted / totalWeight) * 10) / 10;
}

export function validateProgressPercentage(value, label = 'Progress') {
  const percentage = Number(value);
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    throw new Error(`${label} must be between 0 and 100 percent.`);
  }
  return Math.round(percentage * 10) / 10;
}

export function validateStageWeight(value) {
  const weight = Number(value);
  if (!Number.isFinite(weight) || weight < 0 || weight > 100) {
    throw new Error('Stage weight must be between 0 and 100.');
  }
  return Math.round(weight * 100) / 100;
}

export function validateProgressMode(value) {
  return value === 'automatic' ? 'automatic' : 'manual';
}

export function calculateAutomaticStageProgress(tasks, milestones = []) {
  const taskItems = (Array.isArray(tasks) ? tasks : []).map((task) => {
    const status = task?.status;
    const completion = status === 'completed'
      ? 100
      : validateProgressPercentage(task?.completionPercentage ?? task?.completion_percentage ?? 0, 'Task completion');
    return { weight: Number(task?.weight), completionPercentage: completion };
  });
  if (taskItems.length) return calculateWeightedProgress(taskItems);

  const milestoneItems = (Array.isArray(milestones) ? milestones : [])
    .filter((milestone) => Number.isFinite(Number(milestone?.weight)) && Number(milestone.weight) > 0)
    .map((milestone) => ({
      weight: Number(milestone.weight),
      completionPercentage: validateProgressPercentage(milestone?.completionPercentage ?? 0, 'Milestone completion'),
    }));
  return calculateWeightedProgress(milestoneItems);
}

export function calculateStageProgress(stage, tasks = [], milestones = []) {
  const mode = validateProgressMode(stage?.progressMode ?? stage?.progress_mode);
  if (mode === 'manual') {
    return validateProgressPercentage(stage?.completionPercentage ?? stage?.completion_percentage ?? 0, 'Stage completion');
  }
  return calculateAutomaticStageProgress(tasks, milestones);
}

export function calculateOverallProjectProgress(stages) {
  const validStages = (Array.isArray(stages) ? stages : []).map((stage) => ({
    weight: validateStageWeight(stage?.weight ?? 0),
    completionPercentage: validateProgressPercentage(stage?.completionPercentage ?? stage?.completion_percentage ?? 0, 'Stage completion'),
  })).filter((stage) => stage.weight > 0);
  return calculateWeightedProgress(validStages);
}

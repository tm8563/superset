/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import { t } from '@apache-superset/core/translation';
import { VizType } from '@superset-ui/core';
import {
  ControlPanelSectionConfig,
  ControlPanelsContainerProps,
  ControlSetItem,
  ControlSetRow,
  ControlSubSectionHeader,
  CustomControlItem,
  DEFAULT_SORT_SERIES_DATA,
  SORT_SERIES_CHOICES,
  sharedControls,
} from '@superset-ui/chart-controls';
import {
  DEFAULT_LEGEND_FORM_DATA,
  StackControlOptions,
  StackControlOptionsWithoutStream,
} from './constants';
import { DEFAULT_FORM_DATA } from './Timeseries/constants';
import { BarValueLabelPosition } from './Timeseries/types';
import { defaultXAxis } from './defaults';

const {
  legendMargin,
  legendOrientation,
  legendType,
  showLegend,
  showSelectorLegend,
} = DEFAULT_LEGEND_FORM_DATA;

export const showLegendControl: ControlSetItem = {
  name: 'show_legend',
  config: {
    type: 'CheckboxControl',
    label: t('Show legend'),
    renderTrigger: true,
    default: showLegend,
    description: t('Whether to display a legend for the chart'),
  },
};

export const showSelectorLegendControl: ControlSetItem = {
  name: 'show_selector_legend',
  config: {
    type: 'CheckboxControl',
    label: t('Show All/Invert buttons in legend'),
    renderTrigger: true,
    default: showSelectorLegend,
    description: t(
      'Toggle to show/hide the "All/Invert" buttons in the legend.',
    ),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.show_legend?.value),
  },
};

const legendMarginControl: ControlSetItem = {
  name: 'legendMargin',
  config: {
    type: 'TextControl',
    label: t('Margin'),
    renderTrigger: true,
    isInt: true,
    default: legendMargin,
    description: t('Additional padding for legend.'),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.show_legend?.value),
  },
};

const legendTypeControl: ControlSetItem = {
  name: 'legendType',
  config: {
    type: 'SelectControl',
    freeForm: false,
    label: t('Type'),
    choices: [
      ['scroll', t('Scroll')],
      ['plain', t('List')],
    ],
    default: legendType,
    renderTrigger: true,
    description: t('Legend type'),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.show_legend?.value),
  },
};

const legendOrientationControl: ControlSetItem = {
  name: 'legendOrientation',
  config: {
    type: 'SelectControl',
    freeForm: false,
    label: t('Orientation'),
    choices: [
      ['top', t('Top')],
      ['bottom', t('Bottom')],
      ['left', t('Left')],
      ['right', t('Right')],
    ],
    default: legendOrientation,
    renderTrigger: true,
    description: t('Legend Orientation'),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.show_legend?.value),
  },
};

export const legendSortControl: ControlSetItem = {
  name: 'legendSort',
  config: {
    type: 'SelectControl',
    label: t('Sort legend'),
    default: null,
    renderTrigger: true,
    choices: [
      ['asc', t('Label ascending')],
      ['desc', t('Label descending')],
      [null, t('Sort by data')],
    ],
    description: t('Changes the sort value of the items in the legend only'),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.show_legend?.value),
  },
};

export const legendSection: ControlSetRow[] = [
  [<ControlSubSectionHeader>{t('Legend')}</ControlSubSectionHeader>],
  [showLegendControl],
  [showSelectorLegendControl],
  [legendTypeControl],
  [legendOrientationControl],
  [legendMarginControl],
  [legendSortControl],
];

export const showValueControl: ControlSetItem = {
  name: 'show_value',
  config: {
    type: 'CheckboxControl',
    label: t('Show value'),
    default: false,
    renderTrigger: true,
    description: t('Show series values on the chart'),
  },
};

// Bar-only: fit-aware placement (Auto avoids/suppresses colliding labels on
// stacked segments) plus explicit end/center/base positions. Wired into
// showValueSectionWithoutStream (Bar charts) instead of labelPositionControl
// below, which stays the generic picker for every other "Show value" chart.
export const valueLabelPositionControl: ControlSetItem = {
  name: 'value_label_position',
  config: {
    type: 'SelectControl',
    freeForm: false,
    clearable: false,
    label: t('Value label position'),
    choices: [
      [BarValueLabelPosition.Auto, t('Auto')],
      [BarValueLabelPosition.InsideEnd, t('Inside End')],
      [BarValueLabelPosition.OutsideEnd, t('Outside End')],
      [BarValueLabelPosition.InsideCenter, t('Inside Center')],
      [BarValueLabelPosition.InsideBase, t('Inside Base')],
    ],
    default: DEFAULT_FORM_DATA.valueLabelPosition,
    renderTrigger: true,
    description: t('Choose where to display values relative to the bars'),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.show_value?.value),
  },
};

export const labelPositionControl: ControlSetItem = {
  name: 'label_position',
  config: {
    type: 'SelectControl',
    freeForm: false,
    label: t('Label Position'),
    choices: [
      ['auto', t('Auto')],
      ['top', t('Top')],
      ['inside', t('Inside')],
      ['bottom', t('Bottom')],
      ['left', t('Left')],
      ['right', t('Right')],
    ],
    default: 'auto',
    renderTrigger: true,
    description: t('Position of the data label relative to the data point'),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.show_value?.value),
  },
};

export const colorByPrimaryAxisControl: ControlSetItem = {
  name: 'color_by_primary_axis',
  config: {
    type: 'CheckboxControl',
    label: t('Color By X-Axis'),
    default: false,
    renderTrigger: true,
    description: t('Color bars by x-axis'),
    visibility: ({ controls }: { controls: any }) =>
      (!controls?.stack?.value || controls?.stack?.value === null) &&
      (!controls?.groupby?.value || controls?.groupby?.value?.length === 0),
    shouldMapStateToProps: () => true,
    mapStateToProps: (state: any) => {
      const isHorizontal = state?.controls?.orientation?.value === 'horizontal';
      return {
        label: isHorizontal ? t('Color By Y-Axis') : t('Color By X-Axis'),
        description: isHorizontal
          ? t('Color bars by y-axis')
          : t('Color bars by x-axis'),
      };
    },
  },
};

export const stackControl: ControlSetItem = {
  name: 'stack',
  config: {
    type: 'SelectControl',
    label: t('Stacked Style'),
    renderTrigger: true,
    choices: StackControlOptions,
    default: null,
    description: t('Stack series on top of each other'),
  },
};

export const stackControlWithoutStream: ControlSetItem = {
  ...stackControl,
  config: {
    ...stackControl.config,
    choices: StackControlOptionsWithoutStream,
  },
};

export const onlyTotalControl: ControlSetItem = {
  name: 'only_total',
  config: {
    type: 'CheckboxControl',
    label: t('Only Total'),
    default: true,
    renderTrigger: true,
    description: t(
      'Only show the total value on the stacked chart, and not show on the selected category',
    ),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.show_value?.value) && Boolean(controls?.stack?.value),
  },
};

export const percentageThresholdControl: ControlSetItem = {
  name: 'percentage_threshold',
  config: {
    type: 'TextControl',
    label: t('Percentage threshold'),
    renderTrigger: true,
    isFloat: true,
    default: DEFAULT_FORM_DATA.percentageThreshold,
    description: t(
      'Minimum threshold in percentage points for showing labels.',
    ),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.show_value?.value) &&
      Boolean(controls?.stack?.value) &&
      Boolean(!controls?.only_total?.value),
  },
};

export const showValueSection: ControlSetRow[] = [
  [showValueControl],
  [labelPositionControl],
  [stackControl],
  [onlyTotalControl],
  [percentageThresholdControl],
];

export const colorByPrimaryAxisSection: ControlSetRow[] = [
  [colorByPrimaryAxisControl],
];

export const showValueSectionWithoutStack: ControlSetRow[] = [
  [showValueControl],
  [labelPositionControl],
  [onlyTotalControl],
];

// Bar charts (the only consumer of this section) use the fit-aware
// valueLabelPositionControl instead of the generic labelPositionControl.
export const showValueSectionWithoutStream: ControlSetRow[] = [
  [showValueControl],
  [valueLabelPositionControl],
  [stackControlWithoutStream],
  [onlyTotalControl],
  [percentageThresholdControl],
];

const richTooltipControl: ControlSetItem = {
  name: 'rich_tooltip',
  config: {
    type: 'CheckboxControl',
    label: t('Rich tooltip'),
    renderTrigger: true,
    default: true,
    description: t(
      'Shows a list of all series available at that point in time',
    ),
  },
};

export const tooltipTimeFormatControl: ControlSetItem = {
  name: 'tooltipTimeFormat',
  config: {
    ...sharedControls.x_axis_time_format,
    label: t('Tooltip time format'),
    clearable: false,
  },
};

export const tooltipValuesFormatControl: CustomControlItem = {
  name: 'tooltipValuesFormat',
  config: {
    ...sharedControls.y_axis_format,
    label: t('Number format'),
    clearable: false,
  },
};

const tooltipSortByMetricControl: ControlSetItem = {
  name: 'tooltipSortByMetric',
  config: {
    type: 'CheckboxControl',
    label: t('Tooltip sort by metric'),
    renderTrigger: true,
    default: false,
    description: t(
      'Whether to sort tooltip by the selected metric in descending order. On stacked charts, values are shown in ascending order.',
    ),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.rich_tooltip?.value),
  },
};

const tooltipTotalControl: ControlSetItem = {
  name: 'showTooltipTotal',
  config: {
    type: 'CheckboxControl',
    label: t('Show total'),
    renderTrigger: true,
    default: true,
    description: t('Whether to display the total value in the tooltip'),
    visibility: ({ controls, form_data }: ControlPanelsContainerProps) =>
      Boolean(controls?.rich_tooltip?.value) &&
      form_data.viz_type !== VizType.MixedTimeseries,
  },
};

const tooltipPercentageControl: ControlSetItem = {
  name: 'showTooltipPercentage',
  config: {
    type: 'CheckboxControl',
    label: t('Show percentage'),
    renderTrigger: true,
    default: false,
    description: t('Whether to display the percentage value in the tooltip'),
    visibility: ({ controls, form_data }: ControlPanelsContainerProps) =>
      Boolean(controls?.rich_tooltip?.value) &&
      !controls?.contributionMode?.value &&
      form_data.viz_type !== VizType.MixedTimeseries,
  },
};

const tooltipTruncationControl: ControlSetItem = {
  name: 'tooltipTruncation',
  config: {
    type: 'SelectControl',
    freeForm: false,
    label: t('Truncate labels'),
    renderTrigger: true,
    default: 'end',
    clearable: false,
    choices: [
      ['off', t('Off')],
      ['end', t('End')],
      ['start', t('Start')],
      ['middle', t('Middle')],
    ],
    description: t(
      'Where to place the ellipsis when a tooltip label is too long. Choose Off to always show the full label, or Start when labels share a common prefix.',
    ),
  },
};

export const richTooltipSection: ControlSetRow[] = [
  [<ControlSubSectionHeader>{t('Tooltip')}</ControlSubSectionHeader>],
  [richTooltipControl],
  [tooltipTotalControl],
  [tooltipPercentageControl],
  [tooltipSortByMetricControl],
  [tooltipTimeFormatControl],
  [tooltipTruncationControl],
];

const sortSeriesType: ControlSetItem = {
  name: 'sort_series_type',
  config: {
    type: 'SelectControl',
    freeForm: false,
    label: t('Sort Series By'),
    choices: SORT_SERIES_CHOICES,
    default: DEFAULT_SORT_SERIES_DATA.sort_series_type,
    renderTrigger: true,
    description: t(
      'Based on what should series be ordered on the chart and legend',
    ),
  },
};

const sortSeriesAscending: ControlSetItem = {
  name: 'sort_series_ascending',
  config: {
    type: 'CheckboxControl',
    label: t('Sort Series Ascending'),
    default: DEFAULT_SORT_SERIES_DATA.sort_series_ascending,
    renderTrigger: true,
    description: t('Sort series in ascending order'),
  },
};

const seriesOrderControl: ControlSetItem = {
  name: 'series_order',
  config: {
    type: 'TextControl',
    label: t('Custom Series Order'),
    default: '',
    renderTrigger: true,
    description: t(
      'Comma-separated list of series names to display first in the given order. Unlisted series follow using Sort Series By.',
    ),
  },
};

export const xAxisLabelRotation = {
  name: 'xAxisLabelRotation',
  config: {
    type: 'SelectControl',
    freeForm: true,
    clearable: false,
    label: t('Rotate x axis label'),
    choices: [
      [0, '0°'],
      [45, '45°'],
      [90, '90°'],
    ],
    default: defaultXAxis.xAxisLabelRotation,
    renderTrigger: true,
    description: t('Input field supports custom rotation. e.g. 30 for 30°'),
  },
};

export const xAxisLabelInterval = {
  name: 'xAxisLabelInterval',
  config: {
    type: 'SelectControl',
    freeForm: false,
    clearable: false,
    label: t('X Axis Label Interval'),
    choices: [
      ['auto', t('Auto')],
      ['0', t('All')],
    ],
    default: defaultXAxis.xAxisLabelInterval,
    renderTrigger: true,
    description: t('Choose how many X-Axis labels to show'),
  },
};

export const forceMaxInterval = {
  name: 'force_max_interval',
  config: {
    type: 'CheckboxControl',
    label: t('Force Time Grain as Max Interval'),
    renderTrigger: true,
    default: false,
    description: t(
      'Forces selected Time Grain as the maximum interval for X Axis Labels',
    ),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.time_grain_sqla?.value),
  },
};

export const xAxisMinInterval = {
  name: 'x_axis_min_interval',
  config: {
    type: 'TextControl',
    label: t('X Axis Minimum Interval'),
    renderTrigger: true,
    isFloat: true,
    default: null,
    description: t(
      'Minimum gap between two axis ticks. Only applies to numeric and time ' +
        'axes, where time is expressed in milliseconds. Leave empty for automatic.',
    ),
  },
};

export const yAxisMinInterval = {
  name: 'y_axis_min_interval',
  config: {
    type: 'TextControl',
    label: t('Y Axis Minimum Interval'),
    renderTrigger: true,
    isFloat: true,
    default: null,
    description: t(
      'Minimum gap between two axis ticks. Useful to avoid fractional ticks ' +
        'on integer metrics. Leave empty for automatic.',
    ),
  },
};

export const seriesOrderSection: ControlSetRow[] = [
  [<ControlSubSectionHeader>{t('Series Order')}</ControlSubSectionHeader>],
  [sortSeriesType],
  [sortSeriesAscending],
  [seriesOrderControl],
];

export const truncateXAxis: ControlSetItem = {
  name: 'truncateXAxis',
  config: {
    type: 'CheckboxControl',
    label: t('Truncate X Axis'),
    default: DEFAULT_FORM_DATA.truncateXAxis,
    renderTrigger: true,
    description: t(
      'Truncate X Axis. Can be overridden by specifying a min or max bound. Only applicable for numerical X axis.',
    ),
  },
};

export const xAxisBounds: ControlSetItem = {
  name: 'xAxisBounds',
  config: {
    type: 'BoundsControl',
    label: t('X Axis Bounds'),
    renderTrigger: true,
    default: DEFAULT_FORM_DATA.xAxisBounds,
    description: t(
      'Bounds for numerical X axis. Not applicable for temporal or categorical axes. ' +
        'When left empty, the bounds are dynamically defined based on the min/max of the data. ' +
        "Note that this feature will only expand the axis range. It won't " +
        "narrow the data's extent.",
    ),
    visibility: ({ controls }: ControlPanelsContainerProps) =>
      Boolean(controls?.truncateXAxis?.value),
  },
};

export const minorTicks: ControlSetItem = {
  name: 'minorTicks',
  config: {
    type: 'CheckboxControl',
    label: t('Minor ticks'),
    default: false,
    renderTrigger: true,
    description: t('Show minor ticks on axes.'),
  },
};

export const axisTicks: ControlSetItem = {
  name: 'axisTicks',
  config: {
    type: 'CheckboxControl',
    label: t('Axis ticks'),
    default: true,
    renderTrigger: true,
    description: t('Show the main ticks on axes.'),
  },
};

export const gridlines: ControlSetItem = {
  name: 'gridlines',
  config: {
    type: 'CheckboxControl',
    label: t('Gridlines'),
    default: true,
    renderTrigger: true,
    description: t('Draw split lines for the main value axis ticks.'),
  },
};

export const valueAxisLabels: ControlSetItem = {
  name: 'valueAxisLabels',
  config: {
    type: 'CheckboxControl',
    label: t('Value axis labels'),
    default: true,
    renderTrigger: true,
    description: t('Show the numbers along the value axis.'),
  },
};

export const forceCategorical: ControlSetItem = {
  name: 'forceCategorical',
  config: {
    type: 'CheckboxControl',
    label: t('Force categorical'),
    default: false,
    renderTrigger: true,
    description: t('Make the x-axis categorical'),
  },
};

export const showExtraControls: CustomControlItem = {
  name: 'show_extra_controls',
  config: {
    type: 'CheckboxControl',
    label: t('Extra Controls'),
    renderTrigger: true,
    default: false,
  },
};

/**
 * HSC customization: reference lines and trend lines (see utils/referenceLines.ts).
 * Every control only redraws the chart; none of them runs the query again.
 */
const hasReferenceLines = ({ controls }: ControlPanelsContainerProps) =>
  (Array.isArray(controls?.reference_lines?.value) &&
    controls.reference_lines.value.length > 0) ||
  String(controls?.reference_line_constants?.value ?? '').trim() !== '' ||
  (controls?.reference_band?.value ?? 'none') !== 'none';

export const referenceLinesSection: ControlPanelSectionConfig = {
  label: t('Reference lines and trend'),
  expanded: false,
  controlSetRows: [
    [
      {
        name: 'reference_lines',
        config: {
          type: 'SelectControl',
          label: t('Reference lines'),
          multi: true,
          renderTrigger: true,
          default: DEFAULT_FORM_DATA.referenceLines,
          choices: [
            ['average', t('Average')],
            ['median', t('Median')],
            ['min', t('Minimum')],
            ['max', t('Maximum')],
            ['p25', t('25th percentile')],
            ['p75', t('75th percentile')],
            ['p90', t('90th percentile')],
            ['p95', t('95th percentile')],
          ],
          description: t(
            'Draws a line at the chosen statistic of the values shown in the chart (after filters and row limits).',
          ),
        },
      },
    ],
    [
      {
        name: 'reference_line_constants',
        config: {
          type: 'TextControl',
          label: t('Constant lines'),
          renderTrigger: true,
          default: DEFAULT_FORM_DATA.referenceLineConstants,
          placeholder: t('e.g. 100, 250'),
          description: t(
            'Draws a line at each number typed here, for a target or a limit. Separate several numbers with commas.',
          ),
        },
      },
    ],
    [
      {
        name: 'reference_band',
        config: {
          type: 'SelectControl',
          label: t('Reference band'),
          clearable: false,
          renderTrigger: true,
          default: DEFAULT_FORM_DATA.referenceBand,
          choices: [
            ['none', t('None')],
            ['min_max', t('Min - Max')],
            ['iqr', t('IQR (25th - 75th percentile)')],
            ['stdev', t('±1 Standard Deviation')],
            ['custom', t('Custom bounds')],
          ],
          description: t(
            'Shades a band across the chosen distribution range or custom target interval.',
          ),
        },
      },
    ],
    [
      {
        name: 'reference_band_bounds',
        config: {
          type: 'BoundsControl',
          label: t('Custom band bounds'),
          renderTrigger: true,
          default: DEFAULT_FORM_DATA.referenceBandBounds,
          description: t(
            'Lower and upper bounds for the custom reference band.',
          ),
          visibility: ({ controls }: ControlPanelsContainerProps) =>
            controls?.reference_band?.value === 'custom',
        },
      },
    ],
    [
      {
        name: 'reference_line_scope',
        config: {
          type: 'SelectControl',
          label: t('Compute statistics'),
          clearable: false,
          renderTrigger: true,
          default: DEFAULT_FORM_DATA.referenceLineScope,
          choices: [
            ['all', t('Over all series together')],
            ['series', t('For each series')],
          ],
          description: t(
            'One set of lines/bands for the whole chart, or one set per series in the colour of that series.',
          ),
          visibility: hasReferenceLines,
        },
      },
    ],
    [
      {
        name: 'reference_line_labels',
        config: {
          type: 'CheckboxControl',
          label: t('Label the reference lines'),
          renderTrigger: true,
          default: DEFAULT_FORM_DATA.referenceLineLabels,
          description: t(
            'Writes the name and the value at the end of each line or band.',
          ),
          visibility: hasReferenceLines,
        },
      },
    ],
    [
      {
        name: 'show_trend_line',
        config: {
          type: 'CheckboxControl',
          label: t('Trend line'),
          renderTrigger: true,
          default: DEFAULT_FORM_DATA.showTrendLine,
          description: t(
            'Adds a fitted trend line for each series. It follows the values as drawn, so a stacked chart shows the trend of each part, not of the total.',
          ),
        },
      },
    ],
    [
      {
        name: 'trend_line_model',
        config: {
          type: 'SelectControl',
          label: t('Trend model'),
          clearable: false,
          renderTrigger: true,
          default: DEFAULT_FORM_DATA.trendLineModel,
          choices: [
            ['linear', t('Linear')],
            ['logarithmic', t('Logarithmic')],
            ['exponential', t('Exponential')],
            ['moving_average', t('Moving average')],
          ],
          description: t(
            'Statistical curve or smoothing model fitted to each series.',
          ),
          visibility: ({ controls }: ControlPanelsContainerProps) =>
            Boolean(controls?.show_trend_line?.value),
        },
      },
    ],
    [
      {
        name: 'trend_line_window',
        config: {
          type: 'TextControl',
          label: t('Moving average window'),
          renderTrigger: true,
          isInt: true,
          min: 2,
          default: DEFAULT_FORM_DATA.trendLineWindow,
          description: t('Number of trailing points averaged per step (>= 2).'),
          visibility: ({ controls }: ControlPanelsContainerProps) =>
            Boolean(controls?.show_trend_line?.value) &&
            controls?.trend_line_model?.value === 'moving_average',
        },
      },
    ],
  ],
};

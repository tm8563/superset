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
import { Behavior } from '@superset-ui/core';
import buildQuery from './buildQuery';
import controlPanel from './controlPanel';
import transformProps from './transformProps';
import thumbnail from './images/thumbnail.png';
import thumbnailDark from './images/thumbnail-dark.png';
import example from './images/example.jpg';
import exampleDark from './images/example-dark.jpg';
import {
  EchartsPackedBubblesChartProps,
  EchartsPackedBubblesFormData,
} from './types';
import { EchartsChartPlugin } from '../types';

/**
 * HSC customization: the Packed Bubbles chart of Tableau's "Show Me". One
 * bubble per category, its area proportional to the metric, packed into a
 * cluster with the largest in the middle.
 */
export default class EchartsPackedBubblesChartPlugin extends EchartsChartPlugin<
  EchartsPackedBubblesFormData,
  EchartsPackedBubblesChartProps
> {
  constructor() {
    super({
      buildQuery,
      controlPanel,
      loadChart: () => import('./EchartsPackedBubbles'),
      metadata: {
        behaviors: [
          Behavior.InteractiveChart,
          Behavior.DrillToDetail,
          Behavior.DrillBy,
        ],
        category: t('Part of a Whole'),
        credits: ['https://echarts.apache.org'],
        description: t(
          'Packed Bubble Chart showing each category as a bubble whose area is proportional to a metric, packed into one cluster. Good for seeing at a glance which few categories dominate and how many small ones there are. Positions carry no meaning.',
        ),
        exampleGallery: [{ url: example, urlDark: exampleDark }],
        name: t('Packed Bubbles'),
        tags: [
          t('Bubble'),
          t('Categorical'),
          t('Comparison'),
          t('Proportional'),
          t('ECharts'),
          t('Featured'),
        ],
        thumbnail,
        thumbnailDark,
      },
      transformProps,
    });
  }
}

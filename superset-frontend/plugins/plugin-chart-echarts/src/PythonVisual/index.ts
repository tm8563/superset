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
import thumbnail from './images/thumbnail.png';
import thumbnailDark from './images/thumbnail-dark.png';
import example from './images/example.jpg';
import exampleDark from './images/example-dark.jpg';
import {
  buildQuery,
  controlPanel,
  PythonVisualChartProps,
  PythonVisualFormData,
  transformProps,
} from './shared';
import { EchartsChartPlugin } from '../types';

export { transformProps as PythonVisualTransformProps };

export default class PythonVisualChartPlugin extends EchartsChartPlugin<
  PythonVisualFormData,
  PythonVisualChartProps
> {
  constructor() {
    super({
      buildQuery,
      controlPanel,
      loadChart: () => import('../utils/ScriptVisualView'),
      metadata: {
        behaviors: [Behavior.InteractiveChart],
        category: t('Advanced Analytics'),
        credits: ['https://matplotlib.org'],
        description: t(
          'Sandboxed Python Visual supporting Pandas, NumPy, Matplotlib, Seaborn, and scikit-learn directly inside dashboards and Explore.',
        ),
        exampleGallery: [{ url: example, urlDark: exampleDark }],
        name: t('Python Script Visual'),
        tags: [
          t('Python'),
          t('Matplotlib'),
          t('Seaborn'),
          t('Custom Script'),
          t('Power BI'),
          t('Featured'),
        ],
        thumbnail,
        thumbnailDark,
      },
      transformProps,
    });
  }
}
